export function boundedEditDistance(first: string, second: string, maxDistance: number): number {
  if (!Number.isInteger(maxDistance) || maxDistance < 0) {
    throw new RangeError('INVALID_EDIT_DISTANCE_LIMIT');
  }

  if (first === second) {
    return 0;
  }

  const firstCharacters = Array.from(first);
  const secondCharacters = Array.from(second);
  const outsideLimit = maxDistance + 1;

  if (Math.abs(firstCharacters.length - secondCharacters.length) > maxDistance) {
    return outsideLimit;
  }

  if (firstCharacters.length === 0 || secondCharacters.length === 0) {
    return Math.min(Math.max(firstCharacters.length, secondCharacters.length), outsideLimit);
  }

  let previous = Array.from({ length: secondCharacters.length + 1 }, (_, index) => index);

  for (let row = 1; row <= firstCharacters.length; row += 1) {
    const current: number[] = Array.from(
      { length: secondCharacters.length + 1 },
      () => outsideLimit,
    );

    current[0] = row;

    const start = Math.max(1, row - maxDistance);
    const end = Math.min(secondCharacters.length, row + maxDistance);
    let rowMinimum = row;

    for (let column = start; column <= end; column += 1) {
      const substitutionCost = firstCharacters[row - 1] === secondCharacters[column - 1] ? 0 : 1;

      const distance = Math.min(
        (previous[column] ?? outsideLimit) + 1,
        (current[column - 1] ?? outsideLimit) + 1,
        (previous[column - 1] ?? outsideLimit) + substitutionCost,
      );

      current[column] = distance;
      rowMinimum = Math.min(rowMinimum, distance);
    }

    if (rowMinimum > maxDistance) {
      return outsideLimit;
    }

    previous = current;
  }

  return Math.min(previous[secondCharacters.length] ?? outsideLimit, outsideLimit);
}
