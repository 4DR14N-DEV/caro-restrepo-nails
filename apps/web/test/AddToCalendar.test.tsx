// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddToCalendar } from "../src/components/AddToCalendar";

const google = "https://calendar.google.com/calendar/render?action=TEMPLATE";
const file = "/api/appointments/a1/calendar.ics";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Mobile";
// El iPad se presenta como una Mac.
const IPAD = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15";

function links(userAgent: string, googleCalendarUrl: string | null = google) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  render(<AddToCalendar appointment={{ id: "a1", googleCalendarUrl }} />);
  return screen
    .queryAllByRole("link")
    .map((link) => [link.textContent, link.getAttribute("href"), link.getAttribute("target")]);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AddToCalendar", () => {
  it("en Android y en Windows va primero Google Calendar", () => {
    expect(links(ANDROID)).toEqual([
      ["Agregar a Google Calendar", google, "_blank"],
      ["Otro calendario", file, null],
    ]);
  });

  it.each([IPHONE, IPAD])("en iPhone, iPad y Mac va primero el calendario del equipo", (agent) => {
    expect(links(agent)).toEqual([
      ["Agregar a mi calendario", file, null],
      ["Usar Google Calendar", google, "_blank"],
    ]);
  });

  it("una cita que ya no se puede agregar no muestra nada", () => {
    expect(links(ANDROID, null)).toEqual([]);
  });
});
