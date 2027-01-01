package com.quickquery.portal.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.quickquery.portal.data.PortalRepository;
import com.quickquery.portal.data.PortalRepository.UserWithPassword;
import com.quickquery.portal.model.ApiDtos.AuthResponse;
import com.quickquery.portal.model.ApiDtos.LoginRequest;
import com.quickquery.portal.model.ApiDtos.RegisterRequest;
import com.quickquery.portal.model.ApiUser;
import com.quickquery.portal.security.JwtService;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

class AuthServiceTest {
  private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
  private PortalRepository repository;
  private JwtService jwt;
  private AuthService auth;

  @BeforeEach
  void setUp() {
    repository = mock(PortalRepository.class);
    jwt = mock(JwtService.class);
    auth = new AuthService(repository, encoder, jwt);
    when(jwt.createToken(anyString(), anyString(), anyString())).thenReturn("token");
  }

  private ApiUser user(String role) {
    return new ApiUser(UUID.randomUUID(), "Ada", "ada@example.com", role, "A", Instant.now());
  }

  @Test
  void loginWithCorrectPasswordReturnsToken() {
    ApiUser ada = user("teacher");
    when(repository.findUserWithPasswordByEmail("ada@example.com")).thenReturn(Optional.of(new UserWithPassword(ada, encoder.encode("secret-pass"))));
    AuthResponse response = auth.login(new LoginRequest("ada@example.com", "secret-pass"));
    assertEquals("token", response.token());
    verify(jwt).createToken(ada.id().toString(), "ada@example.com", "teacher");
  }

  @Test
  void wrongPasswordAndUnknownEmailGiveTheSameError() {
    when(repository.findUserWithPasswordByEmail("ada@example.com")).thenReturn(Optional.of(new UserWithPassword(user("student"), encoder.encode("right-pass"))));
    when(repository.findUserWithPasswordByEmail("nobody@example.com")).thenReturn(Optional.empty());
    ResponseStatusException wrong = assertThrows(ResponseStatusException.class, () -> auth.login(new LoginRequest("ada@example.com", "bad")));
    ResponseStatusException unknown = assertThrows(ResponseStatusException.class, () -> auth.login(new LoginRequest("nobody@example.com", "x")));
    assertEquals(401, wrong.getStatusCode().value());
    assertEquals(wrong.getReason(), unknown.getReason());
  }

  @Test
  void registrationAlwaysCreatesAStudentEvenIfAdminRoleRequested() {
    when(repository.createUser(anyString(), anyString(), anyString(), anyString(), anyString())).thenReturn(user("student"));
    auth.register(new RegisterRequest("Ada", "ada@example.com", "long-password", "admin"));
    verify(repository).createUser(eq("Ada"), eq("ada@example.com"), any(), eq("student"), anyString());
  }

  @Test
  void duplicateEmailIsAConflict() {
    when(repository.createUser(anyString(), anyString(), anyString(), anyString(), anyString())).thenThrow(new DuplicateKeyException("dup"));
    ResponseStatusException e = assertThrows(ResponseStatusException.class,
        () -> auth.register(new RegisterRequest("Ada", "ada@example.com", "long-password", null)));
    assertEquals(409, e.getStatusCode().value());
  }
}
