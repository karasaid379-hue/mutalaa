// Placeholder (A21.2). The prebuild check belongs to A21.7 (snapshot copy, `expo prebuild`, manifest and Gradle
// checks) and is not written yet. It fails on purpose so that nobody reads a missing check as a passing one.
console.error('prebuild:check henuz yazilmadi (A21.7). Bu betik yalniz bir yer tutucudur.');
process.exitCode = 2;
