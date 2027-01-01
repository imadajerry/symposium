package com.quickquery.portal.service;

import java.util.List;

/** Minimal RFC 4180 CSV writer that also neutralises spreadsheet formula injection. */
public final class CsvExport {
  private CsvExport() {}

  /** One cell: quoted when needed, and prefixed with ' when a spreadsheet would read it as a formula. */
  public static String cell(Object value) {
    if (value == null) return "";
    String s = String.valueOf(value);
    if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0) {
      s = "'" + s;
    }
    if (s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0) {
      s = "\"" + s.replace("\"", "\"\"") + "\"";
    }
    return s;
  }

  public static String row(List<?> values) {
    StringBuilder sb = new StringBuilder();
    for (int i = 0; i < values.size(); i++) {
      if (i > 0) sb.append(',');
      sb.append(cell(values.get(i)));
    }
    return sb.append("\r\n").toString();
  }

  /** A whole table; starts with a BOM so Excel reads UTF-8 names correctly. */
  public static String table(List<String> header, List<List<Object>> rows) {
    StringBuilder sb = new StringBuilder("\uFEFF").append(row(header));
    rows.forEach(r -> sb.append(row(r)));
    return sb.toString();
  }
}
