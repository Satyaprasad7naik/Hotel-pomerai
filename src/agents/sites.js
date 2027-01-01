// THE OTHER SITES. None of them lets a program read its reviews today, so their agents are switched off.
// Each line says why, and what would switch it on. `rating` and `count` were read by hand on `read`.
export default [
  { name: 'ixigo', rating: 9.2, max: 10, count: 143, read: '2027-01-01', why: 'ixigo’s rules forbid programs.', needs: 'a written yes from ixigo.' },
  { name: 'Agoda', rating: 8.9, max: 10, count: 74, read: '2027-01-01', why: 'It does not show its reviews to programs.', needs: 'the hotel’s own Agoda login.' },
  { name: 'Tripadvisor', rating: 4.9, max: 5, count: 63, read: '2027-01-01', why: 'Its official feed may not be saved or mixed with other sites.', needs: 'an agreement with Tripadvisor.' },
  { name: 'Booking.com', rating: 9.1, max: 10, count: 10, read: '2027-01-01', why: 'It asks programs to prove that they are human.', needs: 'the hotel’s booking system, if that is a Booking.com partner.' },
  { name: 'Hotels.com', rating: 10, max: 10, count: 2, read: '2027-01-01', why: 'Its rules forbid programs.', needs: 'the hotel’s booking system, if that is an Expedia partner.' },
  { name: 'MakeMyTrip and Goibibo', why: 'Their pages did not open for a program.', needs: 'the hotel’s own MakeMyTrip login.' },
];
