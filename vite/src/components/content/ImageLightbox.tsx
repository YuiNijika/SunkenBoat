import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';

export interface LightboxImage {
    src: string;
    alt: string;
    caption: string;
}

interface Props {
    images: LightboxImage[];
    index: number | null;
    onClose: () => void;
    onIndexChange: (index: number) => void;
}

export default function ImageLightbox({ images, index, onClose, onIndexChange }: Props) {
    const open = index !== null && index >= 0 && index < images.length;

    useEffect(() => {
        if (!open || index === null) {
            return;
        }

        const onKeyDown = (event: KeyboardEvent) => {
            if (images.length < 2) {
                return;
            }

            if (event.key === 'ArrowLeft') {
                event.preventDefault();
                onIndexChange((index - 1 + images.length) % images.length);
            }

            if (event.key === 'ArrowRight') {
                event.preventDefault();
                onIndexChange((index + 1) % images.length);
            }
        };

        document.addEventListener('keydown', onKeyDown);

        return () => document.removeEventListener('keydown', onKeyDown);
    }, [images.length, index, onIndexChange, open]);

    if (!open || index === null) {
        return null;
    }

    const image = images[index];
    const multiple = images.length > 1;

    return (
        <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
            <DialogContent
                className="article-lightbox max-w-[min(92vw,1200px)] border-0 bg-transparent p-0 shadow-none"
                aria-label={image.alt !== '' ? `查看图片：${image.alt}` : '查看正文图片'}
            >
                <DialogTitle className="sr-only">{image.alt || '正文图片'}</DialogTitle>

                {multiple ? (
                    <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        className="article-lightbox-btn article-lightbox-prev"
                        aria-label="上一张图片"
                        onClick={() => onIndexChange((index - 1 + images.length) % images.length)}
                    >
                        <ChevronLeft aria-hidden="true" />
                    </Button>
                ) : null}

                <figure className="article-lightbox-figure">
                    <img src={image.src} alt={image.alt} draggable={false} />
                    <figcaption>
                        {image.caption || image.alt ? (
                            <p>{image.caption || image.alt}</p>
                        ) : (
                            <span aria-hidden="true" />
                        )}
                        <div className="article-lightbox-meta">
                            {multiple ? (
                                <span>
                                    {index + 1} / {images.length}
                                </span>
                            ) : null}
                            <a href={image.src} target="_blank" rel="noreferrer">
                                <ExternalLink aria-hidden="true" />
                                查看原图
                            </a>
                        </div>
                    </figcaption>
                </figure>

                {multiple ? (
                    <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        className="article-lightbox-btn article-lightbox-next"
                        aria-label="下一张图片"
                        onClick={() => onIndexChange((index + 1) % images.length)}
                    >
                        <ChevronRight aria-hidden="true" />
                    </Button>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
