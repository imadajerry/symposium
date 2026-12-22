package com.quickquery.portal.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.quickquery.portal.config.QuickQueryProperties;
import java.util.Map;
import org.junit.jupiter.api.Test;

class JwtServiceTest {
  private static JwtService service(String secret, long ttl) {
    return new JwtService(new QuickQueryProperties(secret, ttl, "uploads", "", "m", "u", "m", "e", "e", "*", "development", "", true, 10, 20, null, null, null));
  }

  private static final String SECRET = "unit-test-secret-that-is-at-least-32-chars";

  @Test
  void roundTripKeepsIdentityAndRole() {
    JwtService jwt = service(SECRET, 3600);
    Map<String, Object> claims = jwt.parseToken(jwt.createToken("user-1", "t@example.com", "teacher"));
    assertEquals("user-1", claims.get("sub"));
    assertEquals("t@example.com", claims.get("email"));
    assertEquals("teacher", claims.get("role"));
  }

  @Test
  void expiredTokenIsRejected() {
    JwtService jwt = service(SECRET, -10);
    assertTrue(jwt.parseToken(jwt.createToken("u", "e@x.com", "student")).isEmpty());
  }

  @Test
  void tokenSignedWithAnotherSecretIsRejected() {
    String token = service("another-secret-another-secret-123456", 3600).createToken("u", "e@x.com", "admin");
    assertTrue(service(SECRET, 3600).parseToken(token).isEmpty());
  }

  @Test
  void tamperedPayloadIsRejected() {
    JwtService jwt = service(SECRET, 3600);
    String[] parts = jwt.createToken("u", "e@x.com", "student").split("\\.");
    String forged = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(
        "{\"sub\":\"u\",\"email\":\"e@x.com\",\"role\":\"admin\",\"exp\":9999999999}".getBytes());
    assertTrue(jwt.parseToken(parts[0] + "." + forged + "." + parts[2]).isEmpty());
  }

  @Test
  void garbageIsRejected() {
    JwtService jwt = service(SECRET, 3600);
    assertTrue(jwt.parseToken("not-a-jwt").isEmpty());
    assertTrue(jwt.parseToken("a.b.c").isEmpty());
  }
}
