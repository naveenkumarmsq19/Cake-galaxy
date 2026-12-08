"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "./Storefront";
import PhoneVerification from "./PhoneVerification";
import styles from "./ProductReviews.module.css";

function Stars({ rating }) {
  return <span className={styles.stars} aria-label={rating + " out of 5 stars"}>
    <span aria-hidden="true">{"★".repeat(Math.round(rating))}{"☆".repeat(5 - Math.round(rating))}</span>
  </span>;
}

export default function ProductReviews({ productId, productName }) {
  const { api, session, sessionLoaded } = useStore();
  const apiRef = useRef(api);
  apiRef.current = api;
  const endpoint = "/products/" + encodeURIComponent(productId) + "/reviews";
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [eligibility, setEligibility] = useState(null);
  const [eligibilityError, setEligibilityError] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [phone, setPhone] = useState("");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setListError("");
    apiRef.current(endpoint + "?page=" + page).then(value => {
      if (active) setData(value);
    }).catch(error => {
      if (active) { setData(null); setListError(error.message); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, page, revision]);

  useEffect(() => {
    let active = true;
    setEligibility(null); setEligibilityError("");
    if (sessionLoaded && session.authenticated) {
      apiRef.current(endpoint + "/eligibility").then(value => {
        if (active) setEligibility(value);
      }).catch(error => { if (active) setEligibilityError(error.message); });
    }
    return () => { active = false; };
  }, [endpoint, sessionLoaded, session.authenticated, session.phone, revision]);

  async function submit(event) {
    event.preventDefault();
    if (busy || !eligibility?.eligible || !rating || !comment.trim()) return;
    setBusy(true); setFeedback("");
    try {
      await api(endpoint, { method: "POST", body: { rating, comment: comment.trim() } });
      setComment(""); setRating(0); setFeedback("Thank you! Your review has been published.");
      setEligibility({ eligible: false, alreadyReviewed: true });
      setPage(1); setRevision(value => value + 1);
    } catch (error) {
      setFeedback(error.message);
      if (error.status === 409 || error.status === 403) setRevision(value => value + 1);
    } finally { setBusy(false); }
  }

  return <section className={"section " + styles.section} aria-labelledby="product-reviews-title">
    <div className="section-heading"><div>
      <h2 id="product-reviews-title">Customer reviews</h2>
      <p>What customers say about {productName}.</p>
    </div></div>
    <div className={styles.grid}>
      <div className={styles.panel}>
        {loading ? <p role="status">Loading reviews…</p> : listError ? <div>
          <p role="alert">{listError}</p><button type="button" className="button outline" onClick={() => setRevision(v => v + 1)}>Try again</button>
        </div> : data && <>
          <div className={styles.summary}>{data.count ? <>
            <strong>{data.average.toFixed(1)} / 5</strong><Stars rating={data.average}/>
            <span>{data.count} {data.count === 1 ? "review" : "reviews"}</span>
          </> : <p>No reviews yet. Be the first to share your experience.</p>}</div>
          {data.reviews.map(review => <article key={review.id} className={styles.review}>
            <div className={styles.reviewHeader}><strong>Verified customer</strong><span className={styles.verified}>Verified purchase</span></div>
            <Stars rating={review.rating}/>
            <p className={styles.comment}>{review.comment}</p>
            <time dateTime={review.createdAt}>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(review.createdAt))}</time>
          </article>)}
          {(page > 1 || data.hasMore) && <div className={styles.pagination}>
            <button type="button" className="button outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</button>
            <span>Page {page}</span>
            <button type="button" className="button outline" disabled={!data.hasMore} onClick={() => setPage(p => p + 1)}>Next</button>
          </div>}
        </>}
      </div>
      <div className={styles.panel}>
        <h3>Write a review</h3>
        <p className="subtle">Reviews are available to customers who have received this product.</p>
        {!sessionLoaded ? <p role="status">Checking your account…</p> : !session.authenticated ? <>
          {showLogin ? <PhoneVerification phone={phone} onPhoneChange={setPhone}/> :
            <button type="button" className="button outline" onClick={() => setShowLogin(true)}>Sign in to review</button>}
        </> : eligibilityError ? <>
          <p role="alert">{eligibilityError}</p><button type="button" className="button outline" onClick={() => setRevision(v => v + 1)}>Try again</button>
        </> : !eligibility ? <p role="status">Checking your purchase…</p> : eligibility.alreadyReviewed ? <p>You have already reviewed this product.</p> : !eligibility.eligible ? <p>Once your order for this product is delivered, you can leave a review here.</p> :
          <form onSubmit={submit} className={styles.form}>
            <fieldset className={styles.ratingField}>
              <legend>Your rating</legend>
              <div className={styles.ratingOptions}>{[1, 2, 3, 4, 5].map(value =>
                <label key={value} className={value <= rating ? styles.selected : ""}>
                  <input type="radio" name="product-review-rating" value={value} checked={rating === value}
                    onChange={() => setRating(value)} required disabled={busy} aria-label={value + (value === 1 ? " star" : " stars")}/>
                  <span aria-hidden="true">{value <= rating ? "★" : "☆"}</span>
                </label>)}</div>
            </fieldset>
            <label htmlFor="product-review-comment">Your experience</label>
            <textarea id="product-review-comment" value={comment} onChange={e => setComment(e.target.value)}
              rows={4} maxLength={1000} required disabled={busy} placeholder="Tell us about your cake…"/>
            <p className="subtle">Your review is public. Please do not include names, phone numbers or other personal details.</p>
            <button className="button" type="submit" disabled={busy || !rating || !comment.trim()} aria-busy={busy}>
              {busy ? "Publishing…" : "Submit review"}
            </button>
          </form>}
        {feedback && <p role="status" className={styles.feedback}>{feedback}</p>}
      </div>
    </div>
  </section>;
}
