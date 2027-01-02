package com.quickquery.portal.service;

import com.quickquery.portal.config.QuickQueryProperties;
import com.quickquery.portal.data.MaterialRepository;
import com.quickquery.portal.data.MaterialRepository.FileInfo;
import com.quickquery.portal.model.ApiDtos.Material;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Year;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validates and stores study-library files. Bytes go to the database so they survive redeploys. */
@Service
public class LibraryService {
  private static final String DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  private static final String PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  private static final Set<String> KINDS = Set.of("notes", "study_material", "past_paper");
  /** Types that are safe to show in the browser; everything else is served as a download. */
  public static final Set<String> INLINE_TYPES = Set.of("application/pdf", "image/png", "image/jpeg", "image/gif", "text/plain");
  private static final Map<String, String> EXTENSIONS = Map.of(
      "pdf", "application/pdf", "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif",
      "txt", "text/plain", "md", "text/plain", "docx", DOCX, "pptx", PPTX);
  private static final int MAX_FILES_PER_STUDENT = 25;
  private static final String[] STUBS = {"File uploaded:", "PDF uploaded:", "Image uploaded:", "Word document uploaded:"};

  private final MaterialRepository materials;
  private final FileStorageService storage;
  private final Path uploadRoot;
  private final long maxBytes;

  public LibraryService(MaterialRepository materials, FileStorageService storage, QuickQueryProperties properties,
      @Value("${MATERIAL_MAX_BYTES:15728640}") long maxBytes) {
    this.materials = materials;
    this.storage = storage;
    this.uploadRoot = Path.of(properties.uploadDir()).toAbsolutePath().normalize();
    this.maxBytes = maxBytes;
  }

  /** Throws IllegalArgumentException with a message fit to show the user when the upload is not acceptable. */
  public Material add(UUID subjectId, UUID userId, boolean staff, MultipartFile file, String title, String kind, Integer year, String topic) {
    if (file == null || file.isEmpty()) throw new IllegalArgumentException("Choose a file to share");
    if (file.getSize() > maxBytes) throw new IllegalArgumentException("That file is too large. The limit is " + (maxBytes / (1024 * 1024)) + " MB");
    if (!KINDS.contains(kind)) throw new IllegalArgumentException("Choose notes, study material or past paper");
    if (year != null && (year < 1990 || year > Year.now().getValue() + 1)) throw new IllegalArgumentException("That year does not look right");
    if (!staff && materials.countByUploader(subjectId, userId) >= MAX_FILES_PER_STUDENT) {
      throw new IllegalArgumentException("You have shared the maximum number of files for this subject. Remove one to add another");
    }

    byte[] data;
    try {
      data = file.getBytes();
    } catch (IOException e) {
      throw new IllegalStateException("Failed to read the upload", e);
    }
    String fileName = cleanName(file.getOriginalFilename());
    String contentType = detectType(fileName, data);
    if (contentType == null) throw new IllegalArgumentException("Unsupported file. Share a PDF, Word document, PowerPoint, image or text file");

    String text;
    try {
      text = PPTX.equals(contentType) ? null : usable(storage.extractText(file, contentType));
    } catch (IOException e) {
      throw new IllegalStateException("Failed to read the upload", e);
    }
    String cleanTitle = title == null || title.isBlank() ? fileName : clip(title.strip(), 220);
    String cleanTopic = topic == null || topic.isBlank() ? null : clip(topic.strip(), 200);
    return materials.save(subjectId, userId, cleanTitle, fileName, contentType, kind, "past_paper".equals(kind) ? year : null, cleanTopic, data, text);
  }

  /** The file's bytes: from the database, or from disk for files uploaded before the library existed. */
  public Optional<byte[]> read(FileInfo info) {
    Optional<byte[]> stored = materials.bytes(info.id());
    if (stored.isPresent()) return stored;
    Path path = legacyPath(info);
    try {
      return path != null && Files.isRegularFile(path) ? Optional.of(Files.readAllBytes(path)) : Optional.empty();
    } catch (IOException e) {
      return Optional.empty();
    }
  }

  public void deleteLegacyFile(FileInfo info) {
    Path path = legacyPath(info);
    try {
      if (path != null) Files.deleteIfExists(path);
    } catch (IOException ignored) {
      // the record is gone; a stray file on disk is harmless
    }
  }

  /** Disk path of a pre-library upload, only if it is inside the upload folder. */
  private Path legacyPath(FileInfo info) {
    if (info.storagePath() == null || "db".equals(info.storagePath()) || "inline".equals(info.storagePath())) return null;
    Path path = Path.of(info.storagePath()).toAbsolutePath().normalize();
    return path.startsWith(uploadRoot) ? path : null;
  }

  /** The type is decided from the file's own bytes, never from what the browser claims. */
  static String detectType(String fileName, byte[] d) {
    String ext = fileName.contains(".") ? fileName.substring(fileName.lastIndexOf('.') + 1).toLowerCase() : "";
    String byName = EXTENSIONS.get(ext);
    if (byName == null) return null;
    boolean ok = switch (byName) {
      case "application/pdf" -> startsWith(d, "%PDF-");
      case "image/png" -> startsWith(d, (char) 0x89 + "PNG");
      case "image/jpeg" -> d.length > 3 && (d[0] & 0xFF) == 0xFF && (d[1] & 0xFF) == 0xD8 && (d[2] & 0xFF) == 0xFF;
      case "image/gif" -> startsWith(d, "GIF8");
      case DOCX, PPTX -> d.length > 4 && d[0] == 'P' && d[1] == 'K' && d[2] == 3 && d[3] == 4 && zipHas(d, byName.equals(DOCX) ? "word/" : "ppt/");
      case "text/plain" -> isText(d);
      default -> false;
    };
    return ok ? byName : null;
  }

  private static boolean startsWith(byte[] d, String prefix) {
    byte[] p = prefix.getBytes(StandardCharsets.ISO_8859_1);
    if (d.length < p.length) return false;
    for (int i = 0; i < p.length; i++) if (d[i] != p[i]) return false;
    return true;
  }

  private static boolean zipHas(byte[] d, String dir) {
    try (var zip = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(d))) {
      java.util.zip.ZipEntry entry;
      int seen = 0;
      while ((entry = zip.getNextEntry()) != null && seen++ < 2000) {
        if (entry.getName().startsWith(dir)) return true;
      }
    } catch (IOException e) {
      return false;
    }
    return false;
  }

  private static boolean isText(byte[] d) {
    for (int i = 0; i < Math.min(d.length, 4096); i++) if (d[i] == 0) return false;
    return true;
  }

  private static String usable(String text) {
    if (text == null || text.isBlank()) return null;
    for (String stub : STUBS) if (text.startsWith(stub)) return null;
    return text.replace("\u0000", "");
  }

  private static String cleanName(String name) {
    String base = name == null ? "upload" : name.replace('\\', '/');
    base = base.substring(base.lastIndexOf('/') + 1).replaceAll("[^A-Za-z0-9._ -]", "_").strip();
    return clip(base.isEmpty() ? "upload" : base, 200);
  }

  private static String clip(String s, int max) {
    return s.length() <= max ? s : s.substring(0, max);
  }
}
