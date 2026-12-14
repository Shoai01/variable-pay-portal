import React, { createContext, useContext, useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Lets AppLayout hand its top bar to whichever screen is showing: the screen's
 * title and status chip go into `titleSlot`, its action buttons into
 * `actionsSlot`. `registerHeader` tells the layout a screen has taken over, so
 * it can fall back to the navigation label while a screen is still loading.
 */
export const PageHeaderSlotsContext = createContext(null);

/**
 * Page title, optional status chip and the screen's actions.
 *
 * Inside AppLayout these render in the top bar, so the page body starts
 * straight away with its content. Anywhere else (tests, standalone use) they
 * fall back to a slim inline row.
 *
 * `description` is kept as a hover hint on the title instead of a paragraph
 * under it.
 */
export function PageHeader({ title, status = null, description, children }) {
  const slots = useContext(PageHeaderSlotsContext);
  const registerHeader = slots?.registerHeader;

  useEffect(() => {
    if (!registerHeader) return undefined;
    registerHeader(true);
    return () => registerHeader(false);
  }, [registerHeader]);

  const heading = (
    <>
      <h1
        className="text-sm font-semibold tracking-tight text-[var(--color-text-primary)] truncate"
        title={description}
      >
        {title}
      </h1>
      {status}
    </>
  );

  if (slots) {
    // The slots exist only after the layout's first commit; render nothing
    // until then rather than flashing an inline copy.
    return (
      <>
        {slots.titleSlot && createPortal(heading, slots.titleSlot)}
        {slots.actionsSlot &&
          children &&
          createPortal(children, slots.actionsSlot)}
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex items-center gap-2.5 flex-wrap min-w-0">
        {heading}
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
    </div>
  );
}
