// How each event topic looks on posters and stamps: colours and a small sign.
const LOOKS = {
  general: { base: '#10243f', soft: '#24508f', bright: '#8fb8ff', sign: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6' },
  academic: { base: '#1557d6', soft: '#3f7bea', bright: '#ffd166', sign: 'M2 9l10-5 10 5-10 5zM6 11.500V16c3.500 3 8.500 3 12 0v-4.500' },
  culture: { base: '#b81f55', soft: '#e0557f', bright: '#ffc6a8', sign: 'M5 5c4 1.500 10 1.500 14 0v7c0 4-3 7-7 8-4-1-7-4-7-8zM9 10h.01M15 10h.01M9 14c2 1.500 4 1.500 6 0' },
  music: { base: '#5b39c6', soft: '#8463e6', bright: '#ff9bd6', sign: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z' },
  sports: { base: '#0f7a55', soft: '#2f9d74', bright: '#dcf56b', sign: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c4 5 4 13 0 18M12 3c-4 5-4 13 0 18' },
  opening: { base: '#a85b00', soft: '#ffb84d', bright: '#fff1cf', sign: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z' },
  workshop: { base: '#bd3f18', soft: '#e36a41', bright: '#ffd9c4', sign: 'M14.500 6.500a4 4 0 0 1 5-1l-2.600 2.600 1.900 1.900 2.600-2.600a4 4 0 0 1-5.400 5L8.500 20a2 2 0 0 1-3-3l7.600-7.500a4 4 0 0 1 1.400-3z' },
  networking: { base: '#0b6a7c', soft: '#2b94a6', bright: '#a5f2e3', sign: 'M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM15.500 11a3 3 0 1 0 0-6M3 19c.5-3 2.700-4.500 5.500-4.500S13.500 16 14 19M16 14.500c2.600.2 4.500 1.700 5 4.500' },
}

export function getTopicLook(key) {
  return LOOKS[key] ?? LOOKS.general
}
