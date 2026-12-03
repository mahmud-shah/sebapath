export function roomChoice(roomId: string) {
  return `room:${roomId}`;
}

export function placeChoice(place: string) {
  return `place:${place}`;
}

export function readLocationChoice(choice: string) {
  const separator = choice.indexOf(':');

  if (separator < 0) {
    return {};
  }

  const kind = choice.slice(0, separator);
  const value = choice.slice(separator + 1);

  if (kind === 'room') {
    return { room_id: value };
  }

  if (kind === 'place') {
    return { place: value };
  }

  return {};
}
