package com.quickquery.portal.web;

import com.quickquery.portal.data.ExportRepository;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiUser;
import com.quickquery.portal.service.CsvExport;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** CSV downloads of a subject's quiz results and understanding check-ins, for its teachers only. */
@RestController
@RequestMapping("/api/subjects/{subjectId}/export")
public class ExportController {
  private final PortalRepository portal;
  private final ExportRepository exports;

  public ExportController(PortalRepository portal, ExportRepository exports) {
    this.portal = portal;
    this.exports = exports;
  }

  @GetMapping("/quiz-results.csv")
  public ResponseEntity<byte[]> quizResults(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    String title = requireManager(user, subjectId);
    return csv(title, "quiz-results", CsvExport.table(ExportRepository.QUIZ_HEADER, exports.quizResults(subjectId)));
  }

  @GetMapping("/understanding.csv")
  public ResponseEntity<byte[]> understanding(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    String title = requireManager(user, subjectId);
    return csv(title, "understanding", CsvExport.table(ExportRepository.UNDERSTANDING_HEADER, exports.understanding(subjectId)));
  }

  /** Returns the subject title; 404 for an unknown subject, 403 unless the user teaches it. */
  private String requireManager(ApiUser user, UUID subjectId) {
    var subject = portal.findSubject(subjectId)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found"));
    if (!portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a teacher of this subject");
    }
    return subject.title();
  }

  private static ResponseEntity<byte[]> csv(String subjectTitle, String kind, String body) {
    String slug = subjectTitle.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    String file = (slug.isEmpty() ? "subject" : slug) + "-" + kind + ".csv";
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=utf-8")
        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(file).build().toString())
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .body(body.getBytes(StandardCharsets.UTF_8));
  }
}
