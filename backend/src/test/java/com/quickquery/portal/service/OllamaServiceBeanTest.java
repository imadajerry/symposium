package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import com.quickquery.portal.config.QuickQueryProperties;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

/** Guards against OllamaService becoming un-instantiable by Spring (e.g. several constructors, none @Autowired). */
class OllamaServiceBeanTest {
  @Test
  void springCanCreateOllamaService() {
    var props = new QuickQueryProperties("eval-secret-eval-secret-eval-secret-0000", 3600, "target/x",
        "", "gemini-flash-latest", "http://localhost:11434", "llama3.1", "g", "o", "", "development", "", false, 0, 0,
        null, null, null);
    try (var ctx = new AnnotationConfigApplicationContext()) {
      ctx.registerBean(QuickQueryProperties.class, () -> props);
      ctx.register(OllamaService.class);
      ctx.refresh();
      assertNotNull(ctx.getBean(OllamaService.class));
    }
  }
}
