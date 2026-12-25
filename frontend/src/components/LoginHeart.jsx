// Login heart. Desktop: real 3D anatomical heart (Sketchfab "Heart - animated anatomical 3d model" by assetfactory,
// Sketchfab Standard licence) shown with <model-viewer>. Users who ask for reduced motion get a still Fluent heart (MIT).
// Phones show no heart, so they never download the 3D viewer.
import { useEffect } from "react";
import { t } from "../i18n.jsx";
import heart from "../assets/heart-3d.webp";
import useMedia from "../useMedia.js";

const DESKTOP = "(min-width: 821px)";
const CALM = "(prefers-reduced-motion: reduce)";

export default function LoginHeart() {
  const desktop = useMedia(DESKTOP);
  const calm = useMedia(CALM);
  const show3d = desktop && !calm;

  useEffect(() => {
    // Loaded only here, so other pages never download the 3D viewer.
    if (show3d) import("@google/model-viewer");
  }, [show3d]);

  if (!desktop) return null;
  if (show3d) {
    return (
      <figure className="login-heart login-heart-3d">
        {/* time-scale 1.8: the model's beat is 1.67 s; this makes it about 65 beats a minute.
            Drag (or arrow keys) to rotate; it turns again by itself 3 s after you let go.
            autoplay must be {true}: after a logout the viewer is already loaded and "" would count as off. */}
        <model-viewer src="/models/heart-anatomical.glb" poster={heart}
          alt={t("3D model of a beating human heart. Drag or use the arrow keys to rotate it.")}
          autoplay={true} time-scale="1.8" camera-controls="" disable-zoom="" disable-pan="" touch-action="pan-y"
          auto-rotate="" rotation-per-second="12deg" auto-rotate-delay="3000" interaction-prompt="none"
          camera-orbit="0deg 80deg auto" field-of-view="42deg" max-field-of-view="42deg" exposure={1.1} shadow-intensity="0" loading="eager" />
      </figure>
    );
  }
  return (
    <span className="login-heart" aria-hidden="true">
      <img src={heart} alt="" width="256" height="256" />
    </span>
  );
}
