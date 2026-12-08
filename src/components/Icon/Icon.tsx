// Usage: <Icon name="bell" size={22} />  — colour follows the parent's text colour.
// Decorative by default (hidden from screen readers). Pass `label` when the icon is the
// only content of a button, e.g. <Icon name="bell" label="Notifications" />.
// Icons come from Figma node 2022:8; add new ones to ./icons.ts.
import { useId } from "react";
import { iconMarkup, type IconName } from "./icons";

export type { IconName };

type IconProps = {
  name: IconName;
  size?: number;
  label?: string;
  className?: string;
};

export function Icon({ name, size = 20, label, className }: IconProps) {
  // The Figma icons use SVG masks; mask ids must be unique on the page or icons
  // drawn twice would share one mask.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const markup = iconMarkup[name].replaceAll("__ID__", `-${id}`);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      style={{ flexShrink: 0 }}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
