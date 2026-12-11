# LLM GPU calculator

Estimate how much GPU memory, and which hardware, you need to run an open-weights large language model on your own premises.

**Live version:** [studiogrecoingegneria.it/en/tools/llm-gpu-calculator](https://www.studiogrecoingegneria.it/en/tools/llm-gpu-calculator/) · [versione italiana](https://www.studiogrecoingegneria.it/strumenti/calcolatore-gpu-llm/)

It is a single static page with no dependencies and no tracking: the computation runs entirely in the browser. Open `index.html` locally, or serve the folder with any static web server.

## Inputs

- **Model size**: typical dense models (3–70B parameters), mixture-of-experts models (30B, 120B, 235B) or a custom size with total and active parameters.
- **Weight precision**: 16, 8, 6, 5 or 4 bit.
- **Context per conversation**: 4K to 128K tokens.
- **Concurrent conversations**: 1 to 64.
- **8-bit KV cache**: optional.

## How the estimate works

| Component | Formula |
|---|---|
| Weights | parameters × bytes per parameter (2.0 at 16 bit, 1.06 at 8 bit, 0.82 at 6 bit, 0.69 at 5 bit, 0.56 at 4 bit, quantization scales included) |
| KV cache | KV bytes per token × context × concurrent conversations (halved with an 8-bit cache) |
| Runtime | 1.5 GB + 8% of weights and KV cache (activations, CUDA context, fragmentation) |

KV bytes per token come from typical architectures (layers × KV heads × head size × 2 × 2 bytes, with grouped-query attention). For custom sizes they are interpolated between known models.

**Configurations**: for each GPU class (16 to 180 GB) the calculator finds the smallest power-of-two number of GPUs whose usable memory (92%) holds the total. Configurations with fewer GPUs come first.

**Speed**: decoding is memory-bandwidth bound, so the single-conversation speed is estimated as
`0.6 × total bandwidth × multi-GPU efficiency / (active parameters × bytes per parameter × 1.3 + 0.5 GB)`.
It is an order of magnitude, not a benchmark.

The estimate is deliberately conservative: it assumes every conversation uses its full context. Real figures depend on the model, the inference engine (vLLM, llama.cpp, TensorRT-LLM…), batching and load.

---

# Calcolatore GPU per LLM

Stima quanta memoria GPU, e quale hardware, servono per eseguire in sede un modello linguistico open-weights. Pagina statica, senza dipendenze né tracciamento: il calcolo avviene nel browser. Formule e ipotesi sono descritte sopra.

Per un dimensionamento preciso, con prove sui casi reali: [Studio Greco Ingegneria](https://www.studiogrecoingegneria.it/contatti/).

## License

MIT © 2026 David Greco, Studio Greco Ingegneria
