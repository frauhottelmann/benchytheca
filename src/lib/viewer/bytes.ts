/** An array of numbers that grows while a file is being read */
export class Floats {
	private array = new Float32Array(3 * 1024);
	length = 0;

	push(x: number, y: number, z: number): void {
		if (this.length + 3 > this.array.length) {
			const larger = new Float32Array(this.array.length * 2);
			larger.set(this.array);
			this.array = larger;
		}
		this.array[this.length++] = x;
		this.array[this.length++] = y;
		this.array[this.length++] = z;
	}

	finish = () => this.array.slice(0, this.length);
}

/** The same for whole numbers */
export class Integers {
	private array = new Uint32Array(3 * 1024);
	length = 0;

	push(x: number, y: number, z: number): void {
		if (this.length + 3 > this.array.length) {
			const larger = new Uint32Array(this.array.length * 2);
			larger.set(this.array);
			this.array = larger;
		}
		this.array[this.length++] = x;
		this.array[this.length++] = y;
		this.array[this.length++] = z;
	}

	finish = () => this.array.slice(0, this.length);
}

const POWERS = Array.from({ length: 23 }, (_, n) => 10 ** n);

/**
 * Reads a decimal number directly from bytes. Files contain millions of them, and turning each
 * into a string first would take several times as long. Exact enough for 32 bit floats.
 */
export function parseNumber(bytes: Uint8Array, start: number, end: number): number {
	let at = start;
	const negative = bytes[at] === 45;
	if (negative || bytes[at] === 43) at++;
	let digits = 0;
	let exponent = 0;
	let any = false;
	let fraction = false;
	for (; at < end; at++) {
		const code = bytes[at];
		if (code >= 48 && code <= 57) {
			any = true;
			if (digits < 1e15) {
				digits = digits * 10 + code - 48;
				if (fraction) exponent--;
			} else if (!fraction) exponent++;
		} else if (code === 46 && !fraction) fraction = true;
		else break;
	}
	if (!any) return NaN;
	if (at < end) {
		if ((bytes[at] | 32) !== 101) return NaN;
		let sign = 1;
		let value = 0;
		at++;
		if (bytes[at] === 45 || bytes[at] === 43) sign = bytes[at++] === 45 ? -1 : 1;
		if (at >= end) return NaN;
		for (; at < end; at++) {
			if (bytes[at] < 48 || bytes[at] > 57) return NaN;
			value = value * 10 + bytes[at] - 48;
		}
		exponent += sign * value;
	}
	const scale = (n: number) => POWERS[n] ?? 10 ** n;
	const value = exponent < 0 ? digits / scale(-exponent) : digits * scale(exponent);
	return negative ? -value : value;
}

/** Space, tab, line feed, carriage return and the like */
export const isSpace = (code: number) => code === 32 || (code >= 9 && code <= 13);
