package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class CsvExportTest {
  @Test
  void quotesCommasQuotesAndNewlines() {
    assertEquals("\"a,b\",\"say \"\"hi\"\"\",\"x\ny\"\r\n", CsvExport.row(List.of("a,b", "say \"hi\"", "x\ny")));
  }

  @Test
  void neutralisesFormulaInjection() {
    assertEquals("'=SUM(A1),'+1,'-2,'@x,ok\r\n", CsvExport.row(List.of("=SUM(A1)", "+1", "-2", "@x", "ok")));
  }

  @Test
  void nullsAndNumbers() {
    assertEquals(",3,0.5\r\n", CsvExport.row(java.util.Arrays.asList(null, 3, 0.5)));
  }

  @Test
  void tableHasBomAndHeader() {
    String t = CsvExport.table(List.of("A", "B"), List.of(List.of("x", 1)));
    assertEquals("\uFEFFA,B\r\nx,1\r\n", t);
  }
}
