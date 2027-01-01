package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.quickquery.portal.data.GenerationJobRepository;
import com.quickquery.portal.data.GenerationJobRepository.Job;
import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.service.OllamaService.GeneratedJson;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ContentGenerationServiceTest {
  private final UUID subjectId = UUID.randomUUID();
  private final UUID syllabusId = UUID.randomUUID();
  private PortalRepository repository;
  private GenerationJobRepository jobs;
  private OllamaService ollama;
  private ContentGenerationService service;

  @BeforeEach
  void setUp() {
    repository = mock(PortalRepository.class);
    jobs = mock(GenerationJobRepository.class);
    ollama = mock(OllamaService.class);
    service = new ContentGenerationService(repository, jobs, ollama);
    when(repository.findSyllabusText(syllabusId)).thenReturn(Optional.of("Week 1: Intro"));
  }

  private Job job(int attempts, int max) {
    return new Job(UUID.randomUUID(), subjectId, syllabusId, "running", attempts, max, null, Instant.now(), Instant.now(), Instant.now());
  }

  @Test
  void enqueueMarksSyllabusProcessingAndQueuesJob() {
    when(jobs.enqueue(subjectId, syllabusId, ContentGenerationService.MAX_ATTEMPTS)).thenReturn(job(0, 3));
    service.enqueue(syllabusId, subjectId);
    verify(repository).updateSyllabusStatus(syllabusId, "processing", null);
    verify(jobs).enqueue(subjectId, syllabusId, ContentGenerationService.MAX_ATTEMPTS);
  }

  @Test
  void successfulJobSavesContentForReviewAndMarksDone() {
    Job job = job(1, 3);
    when(ollama.generateSyllabusContent("Week 1: Intro")).thenReturn(new GeneratedJson("raw", "{\"modules\":[]}", null));
    service.runJob(job);
    verify(repository).saveGeneratedContent(subjectId, syllabusId, "ready_for_review", "{\"modules\":[]}", "raw", null);
    verify(repository).updateSyllabusStatus(syllabusId, "processed", null);
    verify(jobs).markDone(job.id());
  }

  @Test
  void failureBeforeLastAttemptIsRequeuedWithBackoff() {
    Job job = job(1, 3);
    when(ollama.generateSyllabusContent(anyString())).thenReturn(new GeneratedJson("raw", "{}", "Gemini timed out"));
    service.runJob(job);
    verify(jobs).requeue(job.id(), "Gemini timed out", 30);
    verify(jobs, never()).markFailed(any(), any());
    verify(repository, never()).saveGeneratedContent(any(), any(), any(), any(), any(), any());
    verify(repository).updateSyllabusStatus(eq(syllabusId), eq("processing"), anyString());
  }

  @Test
  void exceptionOnLastAttemptFailsTheJobAndSyllabus() {
    Job job = job(3, 3);
    when(ollama.generateSyllabusContent(anyString())).thenThrow(new IllegalStateException("connection reset"));
    service.runJob(job);
    verify(jobs).markFailed(job.id(), "connection reset");
    verify(jobs, never()).requeue(any(), any(), anyLong());
    verify(repository).updateSyllabusStatus(syllabusId, "failed", "connection reset");
  }

  @Test
  void lastAttemptKeepsModelOutputForInspection() {
    Job job = job(3, 3);
    when(ollama.generateSyllabusContent(anyString())).thenReturn(new GeneratedJson("raw junk", "{}", "no modules"));
    service.runJob(job);
    verify(repository).saveGeneratedContent(subjectId, syllabusId, "ready_for_review", "{}", "raw junk", "no modules");
    verify(repository).updateSyllabusStatus(syllabusId, "failed", "no modules");
  }

  @Test
  void backoffGrows() {
    assertEquals(30, ContentGenerationService.retryDelaySeconds(1));
    assertEquals(120, ContentGenerationService.retryDelaySeconds(2));
  }
}
