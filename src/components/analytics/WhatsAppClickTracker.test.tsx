import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WhatsAppClickTracker } from "./WhatsAppClickTracker";

afterEach(() => {
  Reflect.deleteProperty(window, "gtag");
  history.replaceState(null, "", "/");
});

it("registra links de WhatsApp em captura com a posição e a URL da página", () => {
  const gtag = vi.fn();
  Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
  history.replaceState(null, "", "/contato?origem=teste#footer");

  const { unmount } = render(
    <>
      <WhatsAppClickTracker />
      <div data-wa-position="rodape">
        <a href="https://wa.me/5531999999999?text=Mensagem" data-wa-position="cta">
          <span>Falar com a COESA</span>
        </a>
        <a href="https://api.whatsapp.com/send?text=Mensagem">Suporte</a>
      </div>
      <a href="https://wa.me/">Compartilhar</a>
      <a href="https://example.com/?link=wa.me">Link comum</a>
    </>,
  );
  const stopClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };
  for (const link of screen.getAllByRole("link")) link.addEventListener("click", stopClick);

  fireEvent.click(screen.getByText("Falar com a COESA"));
  fireEvent.click(screen.getByText("Suporte"));
  fireEvent.click(screen.getByText("Compartilhar"));
  fireEvent.click(screen.getByText("Link comum"));

  const page_location = location.origin + "/contato";
  expect(gtag.mock.calls).toEqual([
    ["event", "whatsapp_click", { link_position: "cta", page_location }],
    ["event", "whatsapp_click", { link_position: "rodape", page_location }],
    ["event", "whatsapp_click", { link_position: "outro", page_location }],
  ]);

  const link = screen.getByText("Compartilhar");
  unmount();
  document.body.append(link);
  fireEvent.click(link);
  link.remove();
  expect(gtag).toHaveBeenCalledTimes(3);
});
