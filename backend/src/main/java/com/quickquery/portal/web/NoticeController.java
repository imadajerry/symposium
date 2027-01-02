package com.quickquery.portal.web;

import com.quickquery.portal.data.NoticeRepository;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Notices and deadlines for a subject, and the signed-in person's alerts. */
@RestController
@RequestMapping("/api")
public class NoticeController {
  private final NoticeRepository notices;
  private final PortalRepository portal;

  public NoticeController(NoticeRepository notices, PortalRepository portal) {
    this.notices = notices;
    this.portal = portal;
  }

  /** {@code dueAt} present makes it a deadline. */
  public record CreateNoticeRequest(@NotBlank @Size(max = 200) String title, @Size(max = 2000) String body, Instant dueAt) {}

  @GetMapping("/subjects/{subjectId}/notices")
  public List<NoticeRepository.Notice> list(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    requireAccess(user, subjectId);
    return notices.list(subjectId);
  }

  @PostMapping("/subjects/{subjectId}/notices")
  public NoticeRepository.Notice create(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId,
      @Valid @RequestBody CreateNoticeRequest request) {
    requireAccess(user, subjectId);
    if (!portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only a teacher of this subject can post notices");
    }
    String body = request.body() == null || request.body().isBlank() ? null : request.body().trim();
    NoticeRepository.Notice notice = notices.create(subjectId, user.id(), request.title().trim(), body, request.dueAt());
    notices.alertSubject(subjectId, user.id(), request.dueAt() == null ? "notice" : "deadline", notice.title());
    return notice;
  }

  @DeleteMapping("/notices/{noticeId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@AuthenticationPrincipal ApiUser user, @PathVariable UUID noticeId) {
    UUID subjectId = notices.findSubjectId(noticeId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Notice not found"));
    if (!portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only a teacher of this subject can remove notices");
    }
    notices.delete(noticeId);
  }

  @GetMapping("/alerts")
  public List<NoticeRepository.Alert> alerts(@AuthenticationPrincipal ApiUser user) {
    return notices.alertsFor(user.id());
  }

  @PostMapping("/alerts/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void markRead(@AuthenticationPrincipal ApiUser user) {
    notices.markAllRead(user.id());
  }

  private void requireAccess(ApiUser user, UUID subjectId) {
    portal.findSubject(subjectId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found"));
    if (!portal.canAccessSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this subject");
    }
  }
}
