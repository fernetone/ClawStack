import { createElement } from "react";
import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { OfficeHydrationGate } from "@/features/office/components/OfficeHydrationGate";

describe("OfficeHydrationGate", () => {
  it("keeps browser-only children out of server markup and hydrates without a mismatch", async () => {
    const recoverableError = vi.fn();
    const childRender = vi.fn();
    function BrowserOnlyOffice() {
      childRender();
      return createElement("div", null, window.location.host);
    }
    const element = <OfficeHydrationGate fallback={<span>Loading office</span>}>
      <BrowserOnlyOffice />
    </OfficeHydrationGate>;
    const markup = renderToString(element);
    expect(markup).toContain("Loading office");
    expect(childRender).not.toHaveBeenCalled();
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = markup;
    let root: Root | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, element, { onRecoverableError: recoverableError });
      });
      expect(container.textContent).toBe(window.location.host);
      expect(recoverableError).not.toHaveBeenCalled();
    } finally {
      await act(async () => root?.unmount());
      container.remove();
    }
  });
});
