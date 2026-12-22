// The app starts at "/", which is the reader (Mobil ekranlar 1).
import { Redirect } from 'expo-router';

export default function Route() {
  return <Redirect href="/oku" />;
}
