package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class ContentReviewTest {
  @Test
  void studentsOnlySeeApprovedContent() {
    for (String status : new String[] {"processing", "ready_for_review", "rejected", "failed"}) {
      assertFalse(ContentReview.isVisible(status, false), status + " must be hidden from students");
    }
    assertTrue(ContentReview.isVisible("approved", false));
  }

  @Test
  void teachersSeeEverything() {
    for (String status : new String[] {"processing", "ready_for_review", "approved", "rejected", "failed"}) {
      assertTrue(ContentReview.isVisible(status, true));
    }
  }

  @Test
  void onlyReviewStatusesAreTeacherSettable() {
    assertTrue(ContentReview.isTeacherSettable("approved"));
    assertFalse(ContentReview.isTeacherSettable("processing"));
    assertFalse(ContentReview.isTeacherSettable("nonsense"));
    assertFalse(ContentReview.isTeacherSettable(null));
  }

  @Test
  void editedContentMustBeAJsonObject() {
    org.junit.jupiter.api.Assertions.assertTrue(ContentReview.isValidEdit("{\"modules\":[]}"));
    org.junit.jupiter.api.Assertions.assertFalse(ContentReview.isValidEdit("[1]"));
    org.junit.jupiter.api.Assertions.assertFalse(ContentReview.isValidEdit("not json"));
    org.junit.jupiter.api.Assertions.assertFalse(ContentReview.isValidEdit(null));
    org.junit.jupiter.api.Assertions.assertFalse(ContentReview.isValidEdit("{\"a\":\"" + "x".repeat(600_000) + "\"}"));
  }
}
