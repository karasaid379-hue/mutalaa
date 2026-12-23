// Adapted from React Native Reusables (kaynak.json).
import { createContext, useContext } from 'react';

import { ThemedText, type ThemedTextProps } from '../ThemedText';

/** What a component hands down to the text inside it, such as the text colour of a button. */
const TextContext = createContext<Pick<ThemedTextProps, 'rol' | 'ton'>>({});

function Text({ rol, ton, ...props }: ThemedTextProps) {
  const context = useContext(TextContext);
  return <ThemedText {...props} rol={rol ?? context.rol} ton={ton ?? context.ton} />;
}

export { Text, TextContext };
