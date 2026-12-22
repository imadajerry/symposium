package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

import com.quickquery.portal.config.QuickQueryProperties;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class FileStorageServiceTest {
  @TempDir Path tmp;

  private FileStorageService storage() {
    QuickQueryProperties props = new QuickQueryProperties("s", 3600, tmp.toString(), "", "m", "u", "m", "e", "e", "*", "development", "", true, 10, 20, null, null, null);
    return new FileStorageService(props, mock(OllamaService.class));
  }

  @Test
  void storesTextFileAndExtractsContent() throws Exception {
    UUID subject = UUID.randomUUID();
    var stored = storage().store(subject, new MockMultipartFile("file", "syllabus.txt", "text/plain", "Week 1: Intro".getBytes()));
    assertEquals("Week 1: Intro", stored.extractedText());
    assertTrue(Files.exists(Path.of(stored.storagePath())));
    assertTrue(Path.of(stored.storagePath()).startsWith(tmp.resolve(subject.toString())));
  }

  @Test
  void pathTraversalInFileNameStaysInsideSubjectFolder() {
    UUID subject = UUID.randomUUID();
    var stored = storage().store(subject, new MockMultipartFile("file", "../../etc/passwd.txt", "text/plain", "x".getBytes()));
    assertTrue(Path.of(stored.storagePath()).normalize().startsWith(tmp.resolve(subject.toString())));
    assertTrue(!stored.fileName().contains("/"));
  }

  @Test
  void rejectsUnsupportedTypesAndEmptyFiles() {
    FileStorageService storage = storage();
    UUID subject = UUID.randomUUID();
    assertThrows(IllegalArgumentException.class,
        () -> storage.store(subject, new MockMultipartFile("file", "run.exe", "application/x-msdownload", "MZ".getBytes())));
    assertThrows(IllegalArgumentException.class,
        () -> storage.store(subject, new MockMultipartFile("file", "empty.txt", "text/plain", new byte[0])));
  }
}
