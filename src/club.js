// Display existing fixtures and cached messages under the current club name.
export function displayClubName(value) {
  return String(value ?? "")
    .replace(/\bManor Lakes Football Club\b/gi, "Manor Lakes Soccer Club")
    .replace(/\bManor Lakes FC\b/gi, "Manor Lakes SC")
    .replace(/\bMLFC\b/g, "MLSC");
}
