package com.quickquery.portal.web;

import com.quickquery.portal.data.MaterialRepository;
import com.quickquery.portal.data.MaterialRepository.FileInfo;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiDtos.Material;
import com.quickquery.portal.model.ApiUser;
import com.quickquery.portal.service.LibraryService;
import com.quickquery.portal.service.RetrievalService;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/**
 * The study library of a subject: notes, study materials and past papers. Anyone enrolled can read and share;
 * staff of the subject can remove anything, and people can remove their own files.
 */
@RestController
@RequestMapping("/api")
public class LibraryController {
  private final PortalRepository subjects;
  private final MaterialRepository materials;
  private final LibraryService library;
  private final RetrievalService retrieval;

  public LibraryController(PortalRepository subjects, MaterialRepository materials, LibraryService library, RetrievalService retrieval) {
    this.subjects = subjects;
    this.materials = materials;
    this.library = library;
    this.retrieval = retrieval;
  }

  @GetMapping("/subjects/{subjectId}/materials")
  public List<Material> list(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId, @RequestParam(required = false) String q) {
    requireAccess(user, subjectId);
    return materials.list(subjectId, q != null && q.length() > 200 ? q.substring(0, 200) : q);
  }

  @PostMapping("/subjects/{subjectId}/materials")
  public Material upload(
      @AuthenticationPrincipal ApiUser user,
      @PathVariable UUID subjectId,
      @RequestParam MultipartFile file,
      @RequestParam(required = false) String title,
      @RequestParam(required = false, defaultValue = "study_material") String kind,
      @RequestParam(required = false) Integer year,
      @RequestParam(required = false) String topic
  ) {
    requireAccess(user, subjectId);
    boolean staff = subjects.canManageSubject(user, subjectId);
    Material material;
    try {
      material = library.add(subjectId, user.id(), staff, file, title, kind, year, topic);
    } catch (IllegalArgumentException e) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
    }
    // Staff files also feed the AI assistant; rebuild its index without holding up the response.
    if (staff) CompletableFuture.runAsync(() -> retrieval.reindexSubjectAsync(subjectId));
    return material;
  }

  @GetMapping("/materials/{id}/file")
  public ResponseEntity<ByteArrayResource> download(@AuthenticationPrincipal ApiUser user, @PathVariable UUID id) {
    FileInfo info = materials.findFile(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
    requireAccess(user, info.subjectId());
    byte[] bytes = library.read(info).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "This file is no longer available"));
    // Only types a browser cannot run are shown in the page; everything else is a download.
    boolean inline = LibraryService.INLINE_TYPES.contains(info.contentType());
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(info.contentType()))
        .contentLength(bytes.length)
        .header(HttpHeaders.CONTENT_DISPOSITION, (inline ? ContentDisposition.inline() : ContentDisposition.attachment()).filename(info.fileName()).build().toString())
        .header("X-Content-Type-Options", "nosniff")
        .header(HttpHeaders.CACHE_CONTROL, "private, max-age=300")
        .body(new ByteArrayResource(bytes));
  }

  @DeleteMapping("/materials/{id}")
  public void delete(@AuthenticationPrincipal ApiUser user, @PathVariable UUID id) {
    FileInfo info = materials.findFile(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "File not found"));
    requireAccess(user, info.subjectId());
    boolean own = info.uploadedBy().equals(user.id());
    if (!own && !subjects.canManageSubject(user, info.subjectId())) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the person who shared this file or a teacher can remove it");
    }
    materials.delete(id);
    library.deleteLegacyFile(info);
    if (info.hasText() && ("teacher".equals(info.uploaderRole()) || "admin".equals(info.uploaderRole()))) {
      CompletableFuture.runAsync(() -> retrieval.reindexSubjectAsync(info.subjectId()));
    }
  }

  private void requireAccess(ApiUser user, UUID subjectId) {
    subjects.findSubject(subjectId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found"));
    if (!subjects.canAccessSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this subject");
    }
  }
}
