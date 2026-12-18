import { query } from '../db.js';

export async function recalculateTutorRating(tutorId, client) {
  await query(
    `UPDATE tutors
        SET rating_avg = (
          SELECT ROUND(AVG(rating)::numeric, 2)
          FROM reviews
          WHERE tutor_id = $1
            AND is_deleted = false
        )
      WHERE user_id = $1`,
    [tutorId],
    client,
  );
}
