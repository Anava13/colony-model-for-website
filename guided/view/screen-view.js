/* The screens that get the phone layout: a narrow one, or a phone on its side.
   guided/full-model.css repeats this query; keep the two the same. */

const PHONE = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)';

function onPhone() {
  // MODEL: whether the phone layout is in use (TERMINAL)
  return matchMedia(PHONE).matches;
}

export { PHONE, onPhone };
