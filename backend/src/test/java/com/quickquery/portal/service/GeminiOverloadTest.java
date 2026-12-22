package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.config.QuickQueryProperties;
import com.sun.net.httpserver.HttpServer;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.Test;

class GeminiOverloadTest {
  private static final String OK = "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"a\\\":1}\"}]},\"finishReason\":\"STOP\"}]}\n\n";

  /** Stand-in Gemini: models listed in {@code overloaded} answer 503, others answer normally. */
  private record Fake(HttpServer server, List<String> hits) {}

  private static Fake fake(List<String> overloaded, int status) throws Exception {
    List<String> hits = new CopyOnWriteArrayList<>();
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/", ex -> {
      ex.getRequestBody().readAllBytes();
      String path = ex.getRequestURI().getPath();
      String model = path.substring(path.indexOf("models/") + 7, path.indexOf(':'));
      hits.add(model);
      byte[] body;
      if (overloaded.contains(model)) {
        body = "{\"error\":{\"code\":503,\"status\":\"UNAVAILABLE\"}}".getBytes();
        ex.sendResponseHeaders(status, body.length);
      } else {
        body = OK.getBytes();
        ex.getResponseHeaders().set("Content-Type", "text/event-stream");
        ex.sendResponseHeaders(200, body.length);
      }
      ex.getResponseBody().write(body);
      ex.close();
    });
    server.start();
    return new Fake(server, hits);
  }

  private static OllamaService.LlmJson run(Fake f, String fallback) throws Exception {
    var props = new QuickQueryProperties("eval-secret-eval-secret-eval-secret-0000", 3600, "target/x",
        "key", "primary", "http://localhost:1", "llama3.1", "g", "o", "", "production", "", false, 0, 0,
        "http://127.0.0.1:" + f.server().getAddress().getPort(), null, fallback);
    var svc = new OllamaService(props);
    svc.retryDelaysMs = new long[] {10, 10};
    Method m = OllamaService.class.getDeclaredMethod("generateJson", String.class);
    m.setAccessible(true);
    try {
      return (OllamaService.LlmJson) m.invoke(svc, "hi");
    } finally {
      f.server().stop(0);
    }
  }

  @Test
  void retriesThenFallsBackToSecondModel() throws Exception {
    Fake f = fake(List.of("primary"), 503);
    var r = run(f, "lite");
    assertNull(r.error());
    assertEquals(List.of("primary", "primary", "primary", "lite"), f.hits());
  }

  @Test
  void recoversWithoutFallbackWhenRetrySucceeds() throws Exception {
    // Overloaded only for the first call: simulate by overloading nothing after the first hit.
    Fake f = fake(List.of(), 503);
    assertNull(run(f, "lite").error());
    assertEquals(List.of("primary"), f.hits());
  }

  @Test
  void bothModelsBusyGivesFriendlyMessageWithoutOllamaNoise() throws Exception {
    Fake f = fake(List.of("primary", "lite"), 503);
    var r = run(f, "lite");
    assertEquals(OllamaService.BUSY_MESSAGE, r.error());
    assertEquals(6, f.hits().size());
    assertTrue(!r.error().contains("Ollama"));
  }

  @Test
  void rejectedFallbackModelStillReportsBusy() throws Exception {
    // primary overloaded (503), fallback rejected with 404: user still sees the busy message.
    List<String> hits = new CopyOnWriteArrayList<>();
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/", ex -> {
      ex.getRequestBody().readAllBytes();
      String path = ex.getRequestURI().getPath();
      String model = path.substring(path.indexOf("models/") + 7, path.indexOf(':'));
      hits.add(model);
      byte[] body = "{\"error\":{}}".getBytes();
      ex.sendResponseHeaders(model.equals("primary") ? 503 : 404, body.length);
      ex.getResponseBody().write(body);
      ex.close();
    });
    server.start();
    var r = run(new Fake(server, hits), "nope");
    assertEquals(OllamaService.BUSY_MESSAGE, r.error());
    assertEquals(List.of("primary", "primary", "primary", "nope"), hits);
  }

  @Test
  void otherErrorsAreNotRetried() throws Exception {
    Fake f = fake(List.of("primary"), 400);
    var r = run(f, "lite");
    assertTrue(r.error().contains("Gemini request failed"), r.error());
    assertEquals(List.of("primary"), f.hits());
  }
}
