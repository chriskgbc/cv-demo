"use client";

/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import { createWorker } from "tesseract.js";

type PaletteColor = [number, number, number];

type VisionResponse = Record<string, unknown>;

const SHORTCUTS = [
    {
        label: "Portrait",
        url: "https://images.unsplash.com/photo-1623472251571-961a9ea86784?q=80&w=1988&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    },
    {
        label: "Painting",
        url: "https://images.unsplash.com/photo-1581337204873-ef36aa186caa?q=80&w=2056&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D",
    },
    {
        label: "Screenshot",
        url: "https://i.insider.com/4e0b8f4dccd1d54255060000?width=750&format=jpeg&auto=webp",
    },
] as const;

const VISION_ENDPOINT =
    "https://vision.googleapis.com/v1/images:annotate?key=AIzaSyB1hFvJjdgEmusE_l8y9sYshPAn3-4IS8M";

function colorToCss([red, green, blue]: PaletteColor) {
    return `rgb(${red}, ${green}, ${blue})`;
}

export default function Home() {
    const imgRef = useRef<HTMLImageElement | null>(null);
    const requestIdRef = useRef(0);

    const [imageUrl, setImageUrl] = useState<string>(SHORTCUTS[0].url);
    const [palette, setPalette] = useState<PaletteColor[]>([]);
    const [dominantColor, setDominantColor] = useState<PaletteColor | null>(null);
    const [paletteStatus, setPaletteStatus] = useState("Pick an image to extract colours.");
    const [textResult, setTextResult] = useState("Pick an image to run OCR.");
    const [visionResult, setVisionResult] = useState("Pick an image to analyze.");

    async function processLoadedImage(currentRequestId: number) {
        const image = imgRef.current;

        if (!image) {
            return;
        }

        setPaletteStatus("Loading ...");
        setTextResult("Loading ...");
        setVisionResult("Loading ...");
        setPalette([]);
        setDominantColor(null);

        try {
            const [paletteData, ocrText, visionData] = await Promise.all([
                extractPalette(image),
                recognizeText(image),
                analyzeVision(image.currentSrc || image.src),
            ]);

            if (currentRequestId !== requestIdRef.current) {
                return;
            }

            setPalette(paletteData.colors);
            setDominantColor(paletteData.dominant);
            setPaletteStatus(
                paletteData.colors.length ? "" : "No palette available for this image.",
            );
            setTextResult(ocrText.trim() || "No text detected.");
            setVisionResult(JSON.stringify(visionData, null, 2));
        } catch (error) {
            if (currentRequestId !== requestIdRef.current) {
                return;
            }

            const message = error instanceof Error ? error.message : "Unknown error";
            setPaletteStatus(`Unable to extract colours: ${message}`);
            setTextResult(`Unable to run OCR: ${message}`);
            setVisionResult(`Unable to analyze image: ${message}`);
        }
    }

    function handleShortcut(url: string) {
        setImageUrl(url);
    }

    function handleImageLoad() {
        requestIdRef.current += 1;
        void processLoadedImage(requestIdRef.current);
    }

    function handleImageError() {
        requestIdRef.current += 1;
        setPalette([]);
        setDominantColor(null);
        setPaletteStatus("Unable to load this image. The remote server may block cross-origin access.");
        setTextResult("Unable to run OCR because the image could not be loaded.");
        setVisionResult("Unable to analyze because the image could not be loaded.");
    }

    return (
        <div className="flex flex-1 justify-center px-4 py-10 font-sans text-foreground sm:px-6 lg:px-8">
            <div className="w-full max-w-6xl rounded-[2rem] border border-black/10 bg-white/70 p-6 shadow-[0_24px_80px_rgba(15,23,42,0.08)] backdrop-blur sm:p-8">
                <div className="space-y-8">
                    <section className="space-y-4">
                        <div className="space-y-1 text-center">
                            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-black/45">
                                Interactive Demo
                            </p>
                            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                                Computer Vision 👀
                            </h1>
                        </div>

                        <div className="space-y-3">
                            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-black/55">
                                Image
                            </h4>
                            <img
                                id="image"
                                ref={imgRef}
                                src={imageUrl}
                                className="block max-h-[500px] w-full rounded-2xl border border-black/10 bg-stone-100 object-contain shadow-sm"
                                crossOrigin="anonymous"
                                style={{ maxHeight: 500 }}
                                alt="Selected source"
                                onLoad={handleImageLoad}
                                onError={handleImageError}
                            />

                            <input
                                id="url"
                                className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm text-black shadow-sm outline-none transition focus:border-black/30 focus:ring-4 focus:ring-amber-200/60"
                                value={imageUrl}
                                onChange={(event) => setImageUrl(event.target.value)}
                            />

                            <div id="shortcut" className="flex flex-wrap gap-2">
                                {SHORTCUTS.map((shortcut) => (
                                    <button
                                        key={shortcut.label}
                                        data-url={shortcut.url}
                                        className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white transition hover:bg-black/80"
                                        type="button"
                                        onClick={() => handleShortcut(shortcut.url)}
                                    >
                                        {shortcut.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-black/55">
                            Colour Palette
                        </h4>
                        <div
                            id="palette"
                            className="flex min-h-14 flex-wrap items-center gap-2 rounded-2xl border border-dashed border-black/10 bg-white/60 p-4"
                        >
                            {paletteStatus ? (
                                <span className="text-sm text-black/60">{paletteStatus}</span>
                            ) : (
                                <>
                                    {dominantColor ? (
                                        <div
                                            aria-label="Dominant colour"
                                            className="h-10 w-10 rounded-full border border-black/10"
                                            style={{ backgroundColor: colorToCss(dominantColor) }}
                                        />
                                    ) : null}
                                    {palette.map((color, index) => (
                                        <div
                                            key={`${color.join("-")}-${index}`}
                                            aria-label={`Palette colour ${index + 1}`}
                                            className="h-8 w-8 rounded-full border border-black/10"
                                            style={{ backgroundColor: colorToCss(color) }}
                                        />
                                    ))}
                                </>
                            )}
                        </div>
                    </section>

                    <div className="grid gap-6 lg:grid-cols-2">
                        <section className="space-y-3">
                            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-black/55">
                                Text
                            </h4>
                            <div
                                id="text"
                                className="min-h-48 whitespace-pre-wrap rounded-2xl border border-black/10 bg-white/60 p-4 text-sm leading-6 text-black/75 shadow-sm"
                            >
                                {textResult}
                            </div>
                        </section>

                        <section className="space-y-3">
                            <h4 className="text-sm font-semibold uppercase tracking-[0.2em] text-black/55">
                                Cloud Vision
                            </h4>
                            <pre
                                id="vision"
                                className="min-h-48 overflow-x-auto whitespace-pre-wrap rounded-2xl border border-black/10 bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 shadow-sm"
                            >
                                {visionResult}
                            </pre>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}

async function extractPalette(image: HTMLImageElement) {
    const { getColorSync, getPaletteSync } = await import("colorthief");
    const colors = getPaletteSync(image, { colorCount: 6 });
    const dominant = getColorSync(image);

    return {
        colors: colors?.map((color) => color.array()) ?? [],
        dominant: dominant?.array() ?? null,
    };
}

async function recognizeText(image: HTMLImageElement) {
    const worker = await createWorker("eng");

    try {
        const {
            data: { text },
        } = await worker.recognize(image);

        return text;
    } finally {
        await worker.terminate();
    }
}

async function analyzeVision(imageUri: string): Promise<VisionResponse> {
    // const response = await fetch(VISION_ENDPOINT, {
    //     method: "POST",
    //     headers: { "content-type": "application/json" },
    //     body: JSON.stringify({
    //         requests: [
    //             {
    //                 image: {
    //                     source: {
    //                         imageUri,
    //                     },
    //                 },
    //                 features: [
    //                     { maxResults: 50, type: "LANDMARK_DETECTION" },
    //                     { maxResults: 50, type: "FACE_DETECTION" },
    //                     {
    //                         maxResults: 50,
    //                         model: "builtin/latest",
    //                         type: "OBJECT_LOCALIZATION",
    //                     },
    //                     {
    //                         maxResults: 50,
    //                         model: "builtin/latest",
    //                         type: "LOGO_DETECTION",
    //                     },
    //                     { maxResults: 50, type: "LABEL_DETECTION" },
    //                     {
    //                         maxResults: 50,
    //                         model: "builtin/latest",
    //                         type: "DOCUMENT_TEXT_DETECTION",
    //                     },
    //                     { maxResults: 50, type: "SAFE_SEARCH_DETECTION" },
    //                     { maxResults: 50, type: "IMAGE_PROPERTIES" },
    //                     { maxResults: 50, type: "CROP_HINTS" },
    //                 ],
    //             },
    //         ],
    //     }),
    // });

    // if (!response.ok) {
    //     throw new Error(`Vision request failed with status ${response.status}`);
    // }

    // return (await response.json()) as VisionResponse;
}
