package com.quickquery.portal.service;

import com.quickquery.portal.data.GenerationJobRepository;
import com.quickquery.portal.data.GenerationJobRepository.Job;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.service.OllamaService.GeneratedJson;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Syllabus generation runs as a durable background job. Uploading a syllabus only
 * <em>enqueues</em> a row in {@code generation_jobs}; a scheduled worker claims jobs one at a
 * time, calls the LLM, and retries with backoff when the model times out or returns unusable
 * output. Because the queue lives in Postgres, jobs survive a restart of the web service.
 *
 * <p>The raw model output is always stored next to the parsed JSON for debugging.
 */
@Service
public class ContentGenerationService {
  private static final Logger log = LoggerFactory.getLogger(ContentGenerationService.class);

  static final int MAX_ATTEMPTS = 3;
  /** A job still 'running' after this long is assumed to belong to a dead instance. */
  static final long STALE_AFTER_SECONDS = 20 * 60;

  private final PortalRepository repository;
  private final GenerationJobRepository jobs;
  private final OllamaService ollama;

  public ContentGenerationService(PortalRepository repository, GenerationJobRepository jobs, OllamaService ollama) {
    this.repository = repository;
    this.jobs = jobs;
    this.ollama = ollama;
  }

  /** Queue generation for a syllabus and mark it as processing. Returns immediately. */
  public Job enqueue(UUID syllabusId, UUID subjectId) {
    repository.updateSyllabusStatus(syllabusId, "processing", null);
    Job job = jobs.enqueue(subjectId, syllabusId, MAX_ATTEMPTS);
    log.info("Queued generation job {} for syllabus={}", job.id(), syllabusId);
    return job;
  }

  /** Delay before the next attempt: 30s, then 2 minutes. */
  static long retryDelaySeconds(int attemptsSoFar) {
    return attemptsSoFar <= 1 ? 30 : 120;
  }

  /** Worker tick: runs at most one job per call so a slow model never stacks up threads. */
  @Scheduled(fixedDelayString = "${quickquery.jobs.poll-ms:3000}", initialDelayString = "${quickquery.jobs.initial-delay-ms:5000}")
  public void pollQueue() {
    try {
      jobs.requeueStale(STALE_AFTER_SECONDS);
      Optional<Job> job = jobs.claimNext();
      job.ifPresent(this::runJob);
    } catch (Exception e) {
      log.error("Generation worker tick failed", e);
    }
  }

  /** Executes one claimed job (public for tests). */
  public void runJob(Job job) {
    UUID syllabusId = job.syllabusId();
    log.info("Running generation job {} (attempt {}/{}) syllabus={}", job.id(), job.attempts(), job.maxAttempts(), syllabusId);
    String error;
    GeneratedJson result = null;
    try {
      String text = repository.findSyllabusText(syllabusId).orElse("");
      result = ollama.generateSyllabusContent(text);
      error = result.isFailed() ? result.errorMessage() : null;
    } catch (Exception e) {
      log.warn("Generation job {} threw", job.id(), e);
      error = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
    }

    if (error == null) {
      repository.saveGeneratedContent(job.subjectId(), syllabusId, ContentReview.READY,
          result.contentJson(), result.rawLlmResponse(), null);
      repository.updateSyllabusStatus(syllabusId, "processed", null);
      jobs.markDone(job.id());
      return;
    }

    if (job.attempts() < job.maxAttempts()) {
      long delay = retryDelaySeconds(job.attempts());
      String note = "Attempt " + job.attempts() + " of " + job.maxAttempts() + " failed, retrying: " + error;
      jobs.requeue(job.id(), error, delay);
      repository.updateSyllabusStatus(syllabusId, "processing", note);
      return;
    }

    // Out of attempts: keep whatever the model produced so a teacher can inspect it, and surface the error.
    if (result != null) {
      repository.saveGeneratedContent(job.subjectId(), syllabusId, ContentReview.READY,
          result.contentJson(), result.rawLlmResponse(), error);
    }
    repository.updateSyllabusStatus(syllabusId, "failed", error);
    jobs.markFailed(job.id(), error);
  }
}
