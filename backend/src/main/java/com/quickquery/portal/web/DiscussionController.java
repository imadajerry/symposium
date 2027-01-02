package com.quickquery.portal.web;

import com.quickquery.portal.data.DiscussionRepository;
import com.quickquery.portal.data.DiscussionRepository.PostView;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** The per-subject discussion hub: posts, replies, helpful votes, best answers, reports and moderation. */
@RestController
@RequestMapping("/api")
public class DiscussionController {

  public record PostRequest(@NotBlank @Size(max = 4000) String content, UUID topicId) {}
  public record ReplyRequest(@NotBlank @Size(max = 4000) String content) {}
  public record AcceptRequest(UUID replyId) {}

  private final DiscussionRepository discussion;
  private final PortalRepository portal;

  public DiscussionController(DiscussionRepository discussion, PortalRepository portal) {
    this.discussion = discussion;
    this.portal = portal;
  }

  @GetMapping("/subjects/{subjectId}/discussion")
  public List<PostView> list(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    requireAccess(user, subjectId);
    return discussion.list(subjectId, user.id(), portal.canManageSubject(user, subjectId));
  }

  /** How many posts have news for this user since they last opened Discuss. */
  @GetMapping("/subjects/{subjectId}/discussion/news")
  public Map<String, Integer> news(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    requireAccess(user, subjectId);
    return Map.of("count", discussion.countWithNews(subjectId, user.id()));
  }

  @PutMapping("/subjects/{subjectId}/discussion/seen")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void seen(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    requireAccess(user, subjectId);
    discussion.markSeen(subjectId, user.id());
  }

  @PostMapping("/subjects/{subjectId}/discussion")
  public Map<String, UUID> post(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId, @Valid @RequestBody PostRequest request) {
    requireAccess(user, subjectId);
    return Map.of("id", discussion.createPost(subjectId, user.id(), request.content().trim(), request.topicId()));
  }

  @PostMapping("/discussion/{postId}/replies")
  public Map<String, UUID> reply(@AuthenticationPrincipal ApiUser user, @PathVariable UUID postId, @Valid @RequestBody ReplyRequest request) {
    UUID subjectId = postSubject(postId);
    requireAccess(user, subjectId);
    return Map.of("id", discussion.createReply(postId, user.id(), request.content().trim()));
  }

  /** Toggles "helpful" on a post or a reply. */
  @PostMapping("/discussion/{type}/{targetId}/helpful")
  public Map<String, Boolean> helpful(@AuthenticationPrincipal ApiUser user, @PathVariable String type, @PathVariable UUID targetId) {
    requireAccess(user, subjectOf(type, targetId));
    return Map.of("helpful", discussion.toggleVote(checkType(type), targetId, user.id()));
  }

  @PostMapping("/discussion/{type}/{targetId}/report")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void report(@AuthenticationPrincipal ApiUser user, @PathVariable String type, @PathVariable UUID targetId) {
    requireAccess(user, subjectOf(type, targetId));
    discussion.report(checkType(type), targetId, user.id());
  }

  /** Teachers: keep a reported item and clear its reports. */
  @PostMapping("/discussion/{type}/{targetId}/dismiss-reports")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void dismiss(@AuthenticationPrincipal ApiUser user, @PathVariable String type, @PathVariable UUID targetId) {
    requireManager(user, subjectOf(type, targetId));
    discussion.dismissReports(checkType(type), targetId);
  }

  /** The asker or a teacher picks the best answer; a null reply clears it. */
  @PutMapping("/discussion/{postId}/best-answer")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void bestAnswer(@AuthenticationPrincipal ApiUser user, @PathVariable UUID postId, @RequestBody AcceptRequest request) {
    UUID subjectId = postSubject(postId);
    requireAccess(user, subjectId);
    boolean asker = discussion.postAuthor(postId).map(user.id()::equals).orElse(false);
    if (!asker && !portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the author or a teacher can pick the best answer");
    }
    if (request.replyId() != null && !discussion.replyPost(request.replyId()).map(postId::equals).orElse(false)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That reply is not on this post");
    }
    discussion.accept(postId, request.replyId());
  }

  /** Authors can delete their own items; teachers can delete any. */
  @DeleteMapping("/discussion/{postId}")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void deletePost(@AuthenticationPrincipal ApiUser user, @PathVariable UUID postId) {
    UUID subjectId = postSubject(postId);
    requireAccess(user, subjectId);
    boolean own = discussion.postAuthor(postId).map(user.id()::equals).orElse(false);
    if (!own && !portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only delete your own posts");
    }
    discussion.deletePost(postId);
  }

  @DeleteMapping("/discussion/replies/{replyId}")
  @org.springframework.web.bind.annotation.ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteReply(@AuthenticationPrincipal ApiUser user, @PathVariable UUID replyId) {
    UUID postId = discussion.replyPost(replyId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reply not found"));
    UUID subjectId = postSubject(postId);
    requireAccess(user, subjectId);
    boolean own = discussion.replyAuthor(replyId).map(user.id()::equals).orElse(false);
    if (!own && !portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only delete your own replies");
    }
    discussion.deleteReply(replyId, postId);
  }

  private UUID postSubject(UUID postId) {
    return discussion.postSubject(postId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));
  }

  private UUID subjectOf(String type, UUID targetId) {
    UUID postId = "reply".equals(checkType(type))
        ? discussion.replyPost(targetId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reply not found"))
        : targetId;
    return postSubject(postId);
  }

  private static String checkType(String type) {
    if (!"question".equals(type) && !"reply".equals(type)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown target type");
    }
    return type;
  }

  private void requireAccess(ApiUser user, UUID subjectId) {
    if (!portal.canAccessSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this subject");
    }
  }

  private void requireManager(ApiUser user, UUID subjectId) {
    if (!portal.canManageSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a teacher of this subject");
    }
  }
}
