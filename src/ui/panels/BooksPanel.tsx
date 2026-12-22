// The bookshelf: a list of Chi's books, and a review card for the one that's
// open. Clicking a spine on the shelf opens the same card (BookSpines.tsx,
// which also moves the camera).

import { playSound } from '../../audio/sfx'
import { NAMED_BOOKS, type Book } from '../../content/objects'
import { openPanel, type OpenPanel } from '../../interaction/store'
import { Paper, ToWrite } from './Paper'

const FILE = 'content/books.md'
/** A plain cover for books without a picture, in a colour picked by where they stand. */
const CLOTH = ['#8c4a63', '#3f5d7d', '#5f7a4f', '#b0683f', '#6d5a8c', '#3d7a78']

export function BooksPanel({ open }: { open: OpenPanel }) {
  const book = NAMED_BOOKS.find((b) => b.spine === open.item)
  const show = (item: string | null) => {
    playSound('page')
    openPanel({ ...open, item })
  }
  if (!book)
    return (
      <Paper title="Chi's bookshelf" className="books-panel">
        <p className="info-panel-text">Pick a book, here or on the shelf.</p>
        {NAMED_BOOKS.length ? (
          <ul className="book-list">
            {NAMED_BOOKS.map((b) => (
              <li key={b.spine}>
                <button onClick={() => show(b.spine)}>
                  <span className="book-dot" style={{ background: cloth(b) }} />
                  <span>
                    <strong>{b.title}</strong>
                    {b.author && <em>{b.author}</em>}
                  </span>
                  {b.rating !== null && <Stars rating={b.rating} />}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ToWrite what="Chi's list of books" file={FILE} />
        )}
      </Paper>
    )

  const at = NAMED_BOOKS.indexOf(book)
  const next = NAMED_BOOKS[(at + 1) % NAMED_BOOKS.length]
  return (
    <Paper title={book.title} className="books-panel">
      <div className="book-top">
        {book.cover ? (
          <img className="book-cover" src={`/books/${book.cover}`} alt={`Cover of ${book.title}`} />
        ) : (
          <div className="book-cover is-plain" style={{ background: cloth(book) }} aria-hidden="true">
            <span>{book.title}</span>
            <small>{book.author}</small>
          </div>
        )}
        <div>
          {book.author && <p className="book-author">by {book.author}</p>}
          {book.rating !== null ? <Stars rating={book.rating} /> : <ToWrite what="A star rating" file={FILE} />}
        </div>
      </div>
      {book.review ? <p className="info-panel-text">{book.review}</p> : <ToWrite what="Chi's review" file={FILE} />}
      {book.quote && <blockquote className="book-quote">{book.quote}</blockquote>}
      <div className="info-panel-actions">
        <button className="hud-button" onClick={() => show(null)}>
          All books
        </button>
        {next !== book && (
          <button className="hud-button" onClick={() => show(next.spine)}>
            Next book
          </button>
        )}
      </div>
    </Paper>
  )
}

const cloth = (b: Book) => CLOTH[[...b.spine].reduce((n, c) => n + c.charCodeAt(0), 0) % CLOTH.length]

function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      <span style={{ width: `${(rating / 5) * 100}%` }} />
    </span>
  )
}
