import { useState } from 'react';

// The coloured block at the top of a card.
// With a real image: the WHOLE image is shown (never cropped) over a blurred copy of itself,
// so flyers with text and photos of any shape both fit the container neatly.
// Without an image (or if it fails to load): a gradient with the event title, like the Figma designs.
export default function Poster({ event, children }) {
    const [failed, setFailed] = useState(false);
    const gradient = 'g' + (1 + [...event.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 3);
    const hasImage = Boolean(event.image_url) && !failed;
    return (
        <div className={`poster ${gradient}${hasImage ? ' has-image' : ''}`}>
            {hasImage ? (
                <>
                    <img className="bg" src={event.image_url} alt="" aria-hidden="true" loading="lazy" />
                    <img className="fg" src={event.image_url} alt="" loading="lazy" onError={() => setFailed(true)} />
                </>
            ) : <div className="poster-title">{event.title}</div>}
            {children}
        </div>
    );
}
