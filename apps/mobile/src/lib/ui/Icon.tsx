import { fontScaleLimit, type ColorName } from '@mutalaa/ui-tokens/tokens';
import type { LucideIcon } from 'lucide-react-native';
import { useThemeTokens } from '../theme';
import { useFontScale } from './font-scale';

export interface IconProps {
  icon: LucideIcon;
  /** Size in dp at the default font scale. */
  size?: number;
  ton?: ColorName;
  /** A colour that is not a token, such as the one a navigator hands over. */
  color?: string;
  /** How far the icon follows the font scale. */
  maxScale?: number;
}

/** Decorative: the element around it carries the accessibility label. It grows with the text next to it. */
export function Icon({
  icon: Glyph,
  size = 24,
  ton = 'metin',
  color,
  maxScale = fontScaleLimit.system,
}: IconProps) {
  const tokens = useThemeTokens();
  const factor = Math.min(Math.max(useFontScale(), 1), maxScale);
  return <Glyph color={color ?? tokens[ton]} size={Math.round(size * factor)} strokeWidth={1.5} />;
}
