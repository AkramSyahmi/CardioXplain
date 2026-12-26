// The optional guided tour: who may see it, when it is open, and where its card stands. The tour itself is components/GuidedTour.jsx.
import { createContext, useContext, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "./auth.jsx";

const TourContext = createContext(null);
export const useTour = () => useContext(TourContext);

/** Above the pages, so the tour can be started on any page and shown on the Dashboard. Nothing is saved: it only opens when asked. */
export function TourProvider({ children }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [from, setFrom] = useState(null); // id of the button that started it; the focus goes back there
  const allowed = user?.role === "general_user" && Boolean(user.privacy_accepted);

  // Another page or another account ends it.
  useEffect(() => { if (pathname !== "/dashboard") setFrom(null); }, [pathname]);
  useEffect(() => setFrom(null), [user?.user_id, allowed]);

  function start(button) {
    if (!allowed) return;
    setFrom(button);
    if (pathname !== "/dashboard") navigate("/dashboard");
  }

  return (
    <TourContext.Provider value={{ allowed, from, open: allowed && Boolean(from) && pathname === "/dashboard", start, stop: () => setFrom(null) }}>
      {children}
    </TourContext.Provider>
  );
}

const GAP = 16; // between the menu item and the card
const EDGE = 12; // from the edge of the window

/** Top left corner of the card. Desktop: beside the menu item. Phones: above it. No item: the middle. Always inside the window. */
export function place(target, card, view) {
  const inside = (value, size, room) => Math.max(EDGE, Math.min(value, room - size - EDGE));
  let left = (view.width - card.width) / 2;
  let top = (view.height - card.height) / 2;
  if (target && view.width > 1100) {
    left = target.left + target.width + GAP;
    top = target.top + target.height / 2 - card.height / 2;
  } else if (target) {
    left = target.left + target.width / 2 - card.width / 2;
    top = target.top - GAP - card.height;
  }
  return { left: Math.round(inside(left, card.width, view.width)), top: Math.round(inside(top, card.height, view.height)) };
}
