// On-device guess at which avatar body to start with. The player can override it.
// Uses only the gender output of face-api's age/gender net; nothing is stored or sent.

import { FACE_API_URL, FACE_MODEL_URL } from "./config.js";

const SAMPLES = 5;
const MIN_FACE_PX = 48;

export async function createBodyGuesser() {
  const faceapi = await import(FACE_API_URL);
  await faceapi.tf.ready();
  await faceapi.nets.ageGenderNet.loadFromUri(FACE_MODEL_URL);
  const crop = document.createElement("canvas");
  crop.width = crop.height = 112;
  const votes = [];

  /** Look at one frame. Returns "female" or "male" once sure, else null. */
  return async function guess(picture, landmarks) {
    const width = picture.videoWidth ?? picture.width, height = picture.videoHeight ?? picture.height;
    const [nose, left, right] = [landmarks[0], landmarks[7], landmarks[8]];
    if ([nose, left, right].some((l) => (l?.visibility ?? 0) < 0.8)) return null;
    const size = Math.abs(left.x - right.x) * width * 1.8;
    if (size < MIN_FACE_PX) return null;
    const x = nose.x * width - size / 2;
    const y = nose.y * height - size / 2;
    crop.getContext("2d").drawImage(picture, x, y, size, size, 0, 0, crop.width, crop.height);
    const { gender, genderProbability } = await faceapi.nets.ageGenderNet.predictAgeAndGender(crop);
    votes.push(gender === "female" ? genderProbability : -genderProbability);
    if (votes.length < SAMPLES) return null;
    return votes.reduce((a, b) => a + b, 0) > 0 ? "female" : "male";
  };
}
