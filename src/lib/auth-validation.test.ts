import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTH_MESSAGES,
  firstErrorKey,
  isValidEmail,
  validateLoginFields,
  validateRegisterFields,
  validateResetRequestFields,
} from "./auth-validation";

test("isValidEmail accepts common valid addresses and rejects malformed ones", () => {
  assert.equal(isValidEmail("sara@example.com"), true);
  assert.equal(isValidEmail("sara.name+tag@sub.example.co"), true);
  assert.equal(isValidEmail("invalid"), false);
  assert.equal(isValidEmail("invalid@"), false);
  assert.equal(isValidEmail("@example.com"), false);
  assert.equal(isValidEmail("a b@example.com"), false);
});

test("login validation returns Persian field errors without touching server state", () => {
  assert.deepEqual(validateLoginFields({ email: "", password: "" }), {
    email: AUTH_MESSAGES.emailRequired,
    password: AUTH_MESSAGES.passwordRequired,
  });
  assert.deepEqual(validateLoginFields({ email: "invalid", password: "secret12" }), {
    email: AUTH_MESSAGES.emailInvalid,
  });
  assert.deepEqual(validateLoginFields({ email: "dev@example.com", password: "secret12" }), {});
});

test("register validation enforces name, email format and 8-character password", () => {
  const errors = validateRegisterFields({ name: "ا", email: "bad", password: "123" });
  assert.deepEqual(errors, {
    name: AUTH_MESSAGES.nameShort,
    email: AUTH_MESSAGES.emailInvalid,
    password: AUTH_MESSAGES.passwordShort,
  });
  assert.deepEqual(
    validateRegisterFields({ name: "سارا احمدی", email: "sara@example.com", password: "12345678" }),
    {}
  );
});

test("reset request validation limits the optional note", () => {
  assert.deepEqual(
    validateResetRequestFields({ email: "sara@example.com", note: "x".repeat(501) }),
    { note: AUTH_MESSAGES.noteLong }
  );
  assert.deepEqual(
    validateResetRequestFields({ email: "sara@example.com", note: "کمک" }),
    {}
  );
});

test("firstErrorKey returns the first invalid field for focus management", () => {
  assert.equal(firstErrorKey({ email: "خطا", password: "خطا" }), "email");
  assert.equal(firstErrorKey({}), null);
});
