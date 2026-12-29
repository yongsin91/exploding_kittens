// Player avatars sourced from the asset manifest.

import ASSETS from '../00-assets.js';

export function playerAvatarIndex(playerIndex) {
    return playerIndex % ASSETS.avatars.length;
}

export function updateAvatarImage(img, player) {
    const avatar = ASSETS.avatars[playerAvatarIndex(player.id)];
    if (!avatar) return;

    img.src = avatar.src;
    img.alt = player.name;
    img.width = avatar.size;
    img.height = avatar.size;
}

export function createAvatarImage(player, extraClass) {
    if (!player || !ASSETS.avatars.length) return null;

    const img = document.createElement('img');
    img.className = 'avatar' + (extraClass ? ' ' + extraClass : '');
    img.draggable = false;
    updateAvatarImage(img, player);
    return img;
}
