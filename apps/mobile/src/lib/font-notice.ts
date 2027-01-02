// The licence texts of the fonts of the Quran as they ship with them (K-42 item 9): the files next to the fonts, byte for
// byte. They are read by the build (babel.config.js), so they are never typed into the code.
import amiriQuran from '../../assets/fonts/notices/AmiriQuran-OFL.txt';
import oldMadina from '../../assets/fonts/notices/DigitalKhattOldMadina-LICENSE.txt';

export const AMIRI_QURAN_NOTICE: string = amiriQuran;
export const MUSHAF_A_NOTICE: string = oldMadina;
