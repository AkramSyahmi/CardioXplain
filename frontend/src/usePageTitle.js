import { useEffect } from "react";

// The browser tab names the page, so tabs and the history list can be told apart (WCAG 2.4.2).
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} | CardioXplain`;
    return () => { document.title = "CardioXplain"; };
  }, [title]);
}
