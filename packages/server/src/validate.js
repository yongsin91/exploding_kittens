// Payload shape validation for client socket messages.
//
// Destructuring defaults only cover `undefined`; a JSON `null` or another
// non-object payload throws a TypeError and takes down the whole process.
// These predicates reject malformed messages before any `String()` coercion
// can run on a hostile field value.

function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validHostPayload(payload) {
    return isPlainObject(payload) && typeof payload.name === 'string';
}

function validJoinPayload(payload) {
    return (
        isPlainObject(payload) &&
        typeof payload.code === 'string' &&
        typeof payload.name === 'string'
    );
}

function validRejoinPayload(payload) {
    return isPlainObject(payload) && typeof payload.token === 'string';
}

function validIntentPayload(payload) {
    return isPlainObject(payload) && typeof payload.type === 'string';
}

export {validHostPayload, validJoinPayload, validRejoinPayload, validIntentPayload};
