package com.quickquery.portal.web;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.quickquery.portal.data.DiscussionRepository;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiUser;
import com.quickquery.portal.web.DiscussionController.AcceptRequest;
import com.quickquery.portal.web.DiscussionController.PostRequest;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Permission rules of the discussion hub, with the data layer mocked. */
class DiscussionControllerTest {
  private final UUID subject = UUID.randomUUID();
  private final UUID post = UUID.randomUUID();
  private final UUID reply = UUID.randomUUID();
  private final ApiUser author = user("student");
  private final ApiUser classmate = user("student");
  private final ApiUser outsider = user("student");
  private final ApiUser teacher = user("teacher");

  private DiscussionRepository discussion;
  private PortalRepository portal;
  private DiscussionController controller;

  private static ApiUser user(String role) {
    return new ApiUser(UUID.randomUUID(), role, role + "@x", role, "U", null);
  }

  @BeforeEach
  void setUp() {
    discussion = mock(DiscussionRepository.class);
    portal = mock(PortalRepository.class);
    controller = new DiscussionController(discussion, portal);
    for (ApiUser u : new ApiUser[] {author, classmate, teacher}) when(portal.canAccessSubject(u, subject)).thenReturn(true);
    when(portal.canManageSubject(teacher, subject)).thenReturn(true);
    when(discussion.postSubject(post)).thenReturn(Optional.of(subject));
    when(discussion.postAuthor(post)).thenReturn(Optional.of(author.id()));
    when(discussion.replyPost(reply)).thenReturn(Optional.of(post));
    when(discussion.replyAuthor(reply)).thenReturn(Optional.of(classmate.id()));
  }

  private static void assertStatus(HttpStatus expected, org.junit.jupiter.api.function.Executable call) {
    assertEquals(expected, ((ResponseStatusException) assertThrows(ResponseStatusException.class, call)).getStatusCode());
  }

  @Test
  void outsidersCannotReadPostOrReplyReactReportOrModerate() {
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.list(outsider, subject));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.news(outsider, subject));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.post(outsider, subject, new PostRequest("hi", null)));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.reply(outsider, post, new DiscussionController.ReplyRequest("hi")));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.helpful(outsider, "question", post));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.helpful(outsider, "reply", reply));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.report(outsider, "reply", reply));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.deletePost(outsider, post));
    verify(discussion, never()).createPost(any(), any(), anyString(), any());
    verify(discussion, never()).deletePost(any());
  }

  @Test
  void classmatesCannotDeleteOthersButAuthorsAndTeachersCan() {
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.deletePost(classmate, post));
    verify(discussion, never()).deletePost(post);
    controller.deletePost(author, post);
    controller.deletePost(teacher, post);
    verify(discussion, org.mockito.Mockito.times(2)).deletePost(post);

    assertStatus(HttpStatus.FORBIDDEN, () -> controller.deleteReply(author, reply));
    controller.deleteReply(classmate, reply);
    controller.deleteReply(teacher, reply);
    verify(discussion, org.mockito.Mockito.times(2)).deleteReply(reply, post);
  }

  @Test
  void onlyTheAskerOrATeacherPicksTheBestAnswer() {
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.bestAnswer(classmate, post, new AcceptRequest(reply)));
    controller.bestAnswer(author, post, new AcceptRequest(reply));
    controller.bestAnswer(teacher, post, new AcceptRequest(null));
    verify(discussion).accept(post, reply);
    verify(discussion).accept(post, null);
  }

  @Test
  void bestAnswerMustBelongToThePost() {
    when(discussion.replyPost(reply)).thenReturn(Optional.of(UUID.randomUUID()));
    assertStatus(HttpStatus.BAD_REQUEST, () -> controller.bestAnswer(author, post, new AcceptRequest(reply)));
    verify(discussion, never()).accept(eq(post), any());
  }

  @Test
  void onlyTeachersClearReports() {
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.dismiss(classmate, "question", post));
    assertStatus(HttpStatus.FORBIDDEN, () -> controller.dismiss(author, "reply", reply));
    controller.dismiss(teacher, "reply", reply);
    verify(discussion).dismissReports("reply", reply);
  }

  @Test
  void membersCanReportAndVote() {
    controller.report(classmate, "question", post);
    verify(discussion).report("question", post, classmate.id());
    controller.helpful(classmate, "reply", reply);
    verify(discussion).toggleVote("reply", reply, classmate.id());
  }

  @Test
  void unknownTargetsAndTypesAreRejected() {
    assertStatus(HttpStatus.BAD_REQUEST, () -> controller.helpful(author, "comment", post));
    assertStatus(HttpStatus.NOT_FOUND, () -> controller.helpful(author, "reply", UUID.randomUUID()));
    assertStatus(HttpStatus.NOT_FOUND, () -> controller.deletePost(author, UUID.randomUUID()));
  }

  @Test
  void studentsSeeNoReportCountsButTeachersDo() {
    controller.list(classmate, subject);
    verify(discussion).list(subject, classmate.id(), false);
    controller.list(teacher, subject);
    verify(discussion).list(subject, teacher.id(), true);
  }
}
