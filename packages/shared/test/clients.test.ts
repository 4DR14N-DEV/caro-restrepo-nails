import { describe, expect, it } from "vitest";
import { formatPhone, newPasswordMessage } from "../src/clients.js";

describe("newPasswordMessage", () => {
  it("le dice a la clienta su clave nueva y dónde cambiarla", () => {
    expect(newPasswordMessage({ name: "Ana María", password: "k7m2q9rt4x" })).toBe(
      'Hola Ana María, soy Caro. Tu nueva contraseña es k7m2q9rt4x. Ingresa con tu celular y esta contraseña; puedes cambiarla en "Mi cuenta".',
    );
  });
});

describe("formatPhone", () => {
  it("un celular de Colombia se lee como se dice: 300 123 4567", () => {
    expect(formatPhone("+573001234567")).toBe("300 123 4567");
  });

  it("uno de otro país queda completo, con su prefijo", () => {
    expect(formatPhone("+34612345678")).toBe("+34612345678");
    expect(formatPhone("+5712345")).toBe("+5712345");
  });
});
