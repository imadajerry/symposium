package com.quickquery.portal.service;

import java.util.Set;

/**
 * Teacher review state machine for AI-generated syllabus content.
 *
 * <pre>
 *   processing -> ready_for_review | failed
 *   ready_for_review -> approved | rejected
 *   approved | rejected -> ready_for_review   (a teacher can reopen a decision)
 *
 * Teachers may set ready_for_review, approved or rejected; the generator sets the rest. * </pre>
 *
 * Students only ever see {@code approved} content.
 */
public final class ContentReview {
  public static final String READY = "ready_for_review";
  public static final String APPROVED = "approved";
  public static final String REJECTED = "rejected";

  /** Statuses a teacher may set by hand; the others are set by the generator. */
  private static final Set<String> TEACHER_SETTABLE = Set.of(READY, APPROVED, REJECTED);

  private ContentReview() {}

  private static final int MAX_EDIT_CHARS = 500_000;

  /** A teacher's edited content must be a JSON object of sane size (it is stored as jsonb and shown to students). */
  public static boolean isValidEdit(String json) {
    if (json == null || json.length() > MAX_EDIT_CHARS) return false;
    try {
      return new tools.jackson.databind.ObjectMapper().readTree(json).isObject();
    } catch (Exception e) {
      return false;
    }
  }

  public static boolean isTeacherSettable(String status) {
    return status != null && TEACHER_SETTABLE.contains(status);
  }

  /** Whether a user may see content in this status. Managers see everything; students only approved. */
  public static boolean isVisible(String status, boolean canManage) {
    return canManage || APPROVED.equals(status);
  }
}
