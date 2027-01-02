package com.quickquery.portal.web;

import com.quickquery.portal.data.FlashcardRepository;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.model.ApiUser;
import com.quickquery.portal.service.FlashcardService;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Flashcards and AI summaries: each student's decks are private to them. */
@RestController
@RequestMapping("/api")
public class FlashcardController {
  private final FlashcardService service;
  private final FlashcardRepository repository;
  private final PortalRepository portal;

  public FlashcardController(FlashcardService service, FlashcardRepository repository, PortalRepository portal) {
    this.service = service;
    this.repository = repository;
    this.portal = portal;
  }

  public record CreateDeckRequest(String topic, UUID topicId, String notes, Integer count) {}
  public record ReviewRequest(String grade) {}
  public record DueCards(int total, List<FlashcardRepository.Card> cards) {}

  @PostMapping("/subjects/{subjectId}/flashcards")
  public FlashcardService.DeckView createDeck(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId,
      @RequestBody CreateDeckRequest request) {
    requireAccess(user, subjectId);
    return service.create(subjectId, user.id(), request.topic(), request.topicId(), request.notes(), request.count());
  }

  @GetMapping("/subjects/{subjectId}/flashcards")
  public List<FlashcardRepository.Deck> decks(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId) {
    requireAccess(user, subjectId);
    return repository.decks(subjectId, user.id());
  }

  /** Cards to review now, across the student's decks (or one deck). */
  @GetMapping("/subjects/{subjectId}/flashcards/due")
  public DueCards due(@AuthenticationPrincipal ApiUser user, @PathVariable UUID subjectId,
      @RequestParam(required = false) UUID deckId, @RequestParam(defaultValue = "20") int limit) {
    requireAccess(user, subjectId);
    if (deckId != null) service.ownedDeck(deckId, user.id());
    return new DueCards(repository.dueCount(subjectId, user.id()),
        repository.due(subjectId, user.id(), deckId, Math.max(1, Math.min(50, limit))));
  }

  @GetMapping("/flashcard-decks/{deckId}")
  public FlashcardService.DeckView deck(@AuthenticationPrincipal ApiUser user, @PathVariable UUID deckId) {
    service.ownedDeck(deckId, user.id());
    return service.view(deckId);
  }

  @DeleteMapping("/flashcard-decks/{deckId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteDeck(@AuthenticationPrincipal ApiUser user, @PathVariable UUID deckId) {
    service.ownedDeck(deckId, user.id());
    repository.deleteDeck(deckId);
  }

  @PostMapping("/flashcards/{cardId}/review")
  public FlashcardService.Reviewed review(@AuthenticationPrincipal ApiUser user, @PathVariable UUID cardId,
      @RequestBody ReviewRequest request) {
    return service.review(cardId, user.id(), request.grade());
  }

  private void requireAccess(ApiUser user, UUID subjectId) {
    portal.findSubject(subjectId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Subject not found"));
    if (!portal.canAccessSubject(user, subjectId)) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this subject");
    }
  }
}
