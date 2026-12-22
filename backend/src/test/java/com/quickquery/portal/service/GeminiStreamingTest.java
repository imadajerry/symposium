package com.quickquery.portal.service;

import com.quickquery.portal.config.QuickQueryProperties;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;

class GeminiStreamingTest {
  private static final String OK = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"a\\\":1}\"}]},\"finishReason\":\"STOP\"}]}";

  private static String run(String mode) throws Exception {
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/", ex -> {
      ex.getRequestBody().readAllBytes();
      try {
        switch (mode) {
          case "octet" -> {
            ex.getResponseHeaders().set("Content-Type", "application/octet-stream");
            byte[] b = OK.getBytes();
            ex.sendResponseHeaders(200, b.length);
            ex.getResponseBody().write(b);
          }
          case "sse" -> {
            ex.getResponseHeaders().set("Content-Type", "text/event-stream");
            ex.sendResponseHeaders(200, 0);
            var o = ex.getResponseBody();
            for (String t : new String[] {"{\\\"a\\\":", "1}"}) {
              o.write(("data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"" + t + "\"}]}}]}\n\n").getBytes());
              o.flush(); Thread.sleep(700);
            }
            o.write("data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"\"}]},\"finishReason\":\"STOP\"}]}\n\n".getBytes());
          }
          case "stall" -> { Thread.sleep(3000); ex.sendResponseHeaders(200, 0); }
          case "stallbody" -> {
            ex.sendResponseHeaders(200, OK.length());
            ex.getResponseBody().write(OK.substring(0, 10).getBytes());
            ex.getResponseBody().flush();
            Thread.sleep(3000);
          }
          case "drop" -> {
            ex.sendResponseHeaders(200, OK.length());
            ex.getResponseBody().write(OK.substring(0, 10).getBytes());
            ex.getResponseBody().flush();
            ex.close();
          }
          default -> {}
        }
      } catch (Exception ignored) { }
      ex.close();
    });
    server.start();
    try {
      var props = new QuickQueryProperties("eval-secret-eval-secret-eval-secret-0000", 3600, "target/x",
          "key", "gemini-flash-latest", "http://localhost:1", "llama3.1", "g", "o", "", "development", "", false, 0, 0,
          "http://127.0.0.1:" + server.getAddress().getPort(), null, null);
      var svc = new OllamaService(props, 1000);
      Method m = OllamaService.class.getDeclaredMethod("generateGeminiJson", String.class);
      m.setAccessible(true);
      Object r = m.invoke(svc, "hi");
      return r.toString();
    } finally { server.stop(0); }
  }

  @Test
  void slowStreamedReplySucceedsEvenPastReadTimeout() throws Exception {
    // Total time (~1.4 s) exceeds the 1 s read timeout, but chunks keep arriving.
    org.junit.jupiter.api.Assertions.assertTrue(run("sse").contains("error=null"));
  }

  @Test
  void stalledReplyReportsRootCause() throws Exception {
    String result = run("stall");
    org.junit.jupiter.api.Assertions.assertTrue(result.contains("SocketTimeoutException"), result);
  }
}
