package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class LibraryServiceTest {
  @Test
  void acceptsFilesWhoseBytesMatchTheirExtension() {
    assertEquals("application/pdf", LibraryService.detectType("paper.pdf", "%PDF-1.7 ...".getBytes(StandardCharsets.ISO_8859_1)));
    assertEquals("text/plain", LibraryService.detectType("notes.txt", "plain notes".getBytes(StandardCharsets.UTF_8)));
    assertEquals("image/png", LibraryService.detectType("a.png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 13, 10}));
  }

  @Test
  void rejectsDisguisedAndUnknownFiles() {
    assertNull(LibraryService.detectType("paper.pdf", "not a pdf".getBytes(StandardCharsets.UTF_8)));
    assertNull(LibraryService.detectType("run.exe", new byte[] {'M', 'Z', 0, 0}));
    assertNull(LibraryService.detectType("page.html", "<script>alert(1)</script>".getBytes(StandardCharsets.UTF_8)));
    assertNull(LibraryService.detectType("fake.txt", new byte[] {'M', 'Z', 0, 0}));
    assertNull(LibraryService.detectType("fake.docx", "PK\u0003\u0004 junk".getBytes(StandardCharsets.ISO_8859_1)));
  }
}
