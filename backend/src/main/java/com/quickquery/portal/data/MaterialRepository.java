package com.quickquery.portal.data;

import com.quickquery.portal.model.ApiDtos.Material;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** Study-library files: metadata in course_materials, bytes in material_files. */
@Repository
public class MaterialRepository {
  private static final String COLUMNS = """
      m.id, m.subject_id, m.title, m.file_name, m.content_type, m.kind, m.exam_year, m.topic, m.size_bytes,
      m.uploaded_by, u.name as uploader_name, u.role as uploader_role, m.created_at
      """;

  private final JdbcTemplate jdbc;

  public MaterialRepository(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  /** What is needed to serve or delete a file. storagePath is "db" for files kept in the database. */
  public record FileInfo(UUID id, UUID subjectId, UUID uploadedBy, String uploaderRole, String fileName, String contentType,
      String storagePath, boolean hasText) {}

  @Transactional
  public Material save(UUID subjectId, UUID uploadedBy, String title, String fileName, String contentType, String kind,
      Integer year, String topic, byte[] data, String extractedText) {
    UUID id = jdbc.queryForObject("""
        insert into course_materials (subject_id, uploaded_by, title, file_name, content_type, storage_path, extracted_text,
                                      kind, exam_year, topic, size_bytes)
        values (?, ?, ?, ?, ?, 'db', ?, ?, ?, ?, ?)
        returning id
        """, UUID.class, subjectId, uploadedBy, title, fileName, contentType, extractedText, kind, year, topic, data.length);
    jdbc.update("insert into material_files (material_id, data) values (?, ?)", id, data);
    return find(id).orElseThrow();
  }

  public Optional<Material> find(UUID id) {
    List<Material> rows = jdbc.query("select " + COLUMNS + ", null as snippet from course_materials m join app_users u on u.id = m.uploaded_by where m.id = ?",
        this::map, id);
    return rows.stream().findFirst();
  }

  /** Newest first. With a search text, matching files ranked by relevance with a snippet of the match. */
  public List<Material> list(UUID subjectId, String search) {
    if (search == null || search.isBlank()) {
      return jdbc.query("select " + COLUMNS + ", null as snippet from course_materials m join app_users u on u.id = m.uploaded_by "
          + "where m.subject_id = ? order by m.created_at desc", this::map, subjectId);
    }
    String q = search.strip();
    String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
    return jdbc.query("""
        with query as (select websearch_to_tsquery('english', ?) as tsq)
        select %s,
               case when m.search_tsv @@ query.tsq and m.extracted_text is not null
                    then ts_headline('english', left(m.extracted_text, 100000), query.tsq,
                                     'MaxWords=30, MinWords=12, MaxFragments=1, StartSel="", StopSel=""')
                    end as snippet
        from course_materials m join app_users u on u.id = m.uploaded_by, query
        where m.subject_id = ?
          and (m.search_tsv @@ query.tsq or m.title ilike ? escape '\\' or m.topic ilike ? escape '\\' or m.file_name ilike ? escape '\\')
        order by (m.title ilike ? escape '\\') desc, ts_rank(m.search_tsv, query.tsq) desc, m.created_at desc
        """.formatted(COLUMNS), this::map, q, subjectId, like, like, like, like);
  }

  public Optional<FileInfo> findFile(UUID id) {
    List<FileInfo> rows = jdbc.query("""
        select m.id, m.subject_id, m.uploaded_by, u.role as uploader_role, m.file_name, m.content_type, m.storage_path,
               (m.extracted_text is not null) as has_text
        from course_materials m join app_users u on u.id = m.uploaded_by where m.id = ?
        """, (rs, i) -> new FileInfo(rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class),
            rs.getObject("uploaded_by", UUID.class), rs.getString("uploader_role"), rs.getString("file_name"),
            rs.getString("content_type"), rs.getString("storage_path"), rs.getBoolean("has_text")), id);
    return rows.stream().findFirst();
  }

  /** Bytes kept in the database, if any (files uploaded before V7 live on disk instead). */
  public Optional<byte[]> bytes(UUID id) {
    try {
      return Optional.ofNullable(jdbc.queryForObject("select data from material_files where material_id = ?", byte[].class, id));
    } catch (EmptyResultDataAccessException e) {
      return Optional.empty();
    }
  }

  public int countByUploader(UUID subjectId, UUID userId) {
    Integer n = jdbc.queryForObject("select count(*) from course_materials where subject_id = ? and uploaded_by = ?", Integer.class, subjectId, userId);
    return n == null ? 0 : n;
  }

  public void delete(UUID id) {
    jdbc.update("delete from course_materials where id = ?", id);
  }

  private Material map(ResultSet rs, int row) throws SQLException {
    int yearValue = rs.getInt("exam_year");
    Integer year = rs.wasNull() ? null : yearValue;
    return new Material(rs.getObject("id", UUID.class), rs.getObject("subject_id", UUID.class), rs.getString("title"),
        rs.getString("file_name"), rs.getString("content_type"), rs.getString("kind"), year,
        rs.getString("topic"), rs.getLong("size_bytes"), rs.getObject("uploaded_by", UUID.class), rs.getString("uploader_name"),
        rs.getString("uploader_role"), rs.getTimestamp("created_at").toInstant(), rs.getString("snippet"));
  }
}
