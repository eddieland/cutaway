import type { Role, Move } from './fight.ts'
import { box, paper } from './ink.ts'

const ink: Record<string, string> = {
    k: '#120e24',
    p: '#281831',
    d: '#462340',
    m: '#753047',
    b: '#b6353b',
    r: '#f24c29',
    o: '#ff862c',
    y: '#ffcc51',
    w: '#fff6bd',
    h: '#ffffff',
    a: '#49385c',
    s: '#706188',
    t: '#ac96ba',
    u: '#2c3772',
    l: '#3959be',
    c: '#57bcff',
    i: '#c8f5ff',
    g: '#165368',
    e: '#0b9b8b',
    f: '#42ecb1',
}

function sprite(rows: string[], mirror = false, colors = ink): HTMLCanvasElement {
    const w = Math.max(...rows.map((row) => row.length))
    const g = paper(mirror ? w * 2 : w, rows.length)
    for (const [y, row] of rows.entries()) {
        for (const [x, c] of row.split('').entries()) {
            const paint = colors[c]
            if (paint) {
                box(g, paint, x, y)
                if (mirror) {
                    box(g, paint, w * 2 - x - 1, y)
                }
            }
        }
    }
    return g.canvas
}

// Build the helm, mantle and fists separately so the blow can lead with the hands.
export const helm = sprite(
    [
        '...kk',
        '..kwk',
        '..kyk',
        '.kwyk',
        '.kyokk',
        'kyyrok',
        'kyoork',
        'kyorrk.............k',
        'korbrkk...........kr',
        'korbbok.....kk...kro',
        'kobbbyokk..krk..kroy',
        'krbmmroyykkrok.kroyo',
        'krbmdmroyyrorkkroyor',
        '.krbddmroorbrkroyrrb',
        '.kobmmdrrbbbrroorbmm',
        '..kobmdmbddmbrrbmddp',
        '...krbbddddddmbmdpps',
        '....krrmpppasdddppao',
        '.....kkmpppkpappkaoy',
        '......kkdppkkpskaoro',
        '.....kbbbdpkkkpkordr',
        '.....krmmddkkkpkpddr',
        '......krbddkkpppkpdr',
        '.....krrbbddppppkkpm',
        '....kobbmppkkkkpppkd',
        '...krmmplkkrrrrkkppp',
        '..kbbmpkkkmoywwyrkkk',
        '.kbmdkkppkdroyhhwwyr',
        'kkkkkkdmppkkbroyyyyw',
        '...kpbmkkppkkbbrrroo',
        '..kdrbbpkppppkkkkkrr',
        '.krrmdpmkkppdkpppkbk',
        'kkkkkpkbmdkkpkkpdkpk',
        '....kpkrrmkkkrokpkpp',
        '....kkpbrrmkkyyrkppk',
        '.....kppmbbkkowyokrw',
        '......kkpdbbkkoyrkyy',
        '........kppbmkkrbkro',
        '.........kkpmppkkkkr',
        '...........kppppddpk',
        '............kkpppppd',
        '..............kkkppp',
        '.................kkk',
    ],
    true,
)

export const mantle = sprite(
    [
        '....k..........k',
        '....kk........krk',
        '....krk......krok',
        '....kork....kryork',
        '....kyorkk.koorbrk',
        '....kyrrbrkorrbbbkk',
        '....korrbbrbbmmmmbrkk',
        '.....krbbbmmmdddmbbbrkk',
        '..kk.kbbmmdpkkpppdmmbrrrkk',
        '..krkkkmmppkkrrkkppdmmbrrrkk',
        '..korkkpdpkrooyyrkkpddddmbrrkk',
        '...kyorkkkryyorrrokkpppppdmmbk',
        '...kyoorkkobbdpdbrrokppppppppk',
        '....korrrmmdpkpppdmrrrkkkkpppk',
        '.....krbbmpkkbkkppdmmbrrrkkppk',
        '......kpppkroorkkpppddmmbrrrkk',
        '......kkkkrbbbyorkkkpppddmbrok',
        '.....kbbdkpppmbyyorkkkkppdpbok',
        '....krrbkdpkkpmbrroyyyorkppprk',
        '....krbbkpkbbkppbmmbbrroyokpkr',
        '...krbbmdkroorkppppppdmbbrrokb',
        '...kbbmdkkbombkkpppkkkkpdmrokr',
        '..krbmdkkkmdmkppkkkmmddkppbkro',
        '..kbbmdkkppkkpddmkpprbbmkkkroy',
        '.krbmmkpkppkppmbbmkpkrroorkoyw',
        '.kbmdkppkkkpkkpppbkkpmbrrokroy',
        'kbbdkpppkkkpkkkpppkkpkdmmbkkro',
        'kbdkppkkkdkkpmbkkppkpkpppppbkr',
        'kdkppk.kpppkkbrbmkppkkpkkppmpk',
        'kkppk..kkkpkprrrbmkkkppmmkkppk',
        'kpk.......kkpmrbmmddkppdddmkkk',
        'kk........kpkpmdddpmkkppppppkk',
        '..........kppkkpppkkppkppkpk',
        '.........kdpkkkbbkkpmppkkpk',
        '.........kkkppdmbbrrbmkppk',
        '...........kkkkpppdddppkk',
        '...............kkkkkkkk',
    ],
    true,
)

export const fist = sprite([
    '...kk.........kk',
    '...krk......kkok',
    '...krok...kkryok',
    '...kroykkkroyyrkk',
    '..kkkbooorrorrbbk',
    '.krrbmbrrbbmddmmkk',
    '..kbbmdmddpppdmbrok',
    '..kmmddppppdkppdrook',
    '.krrkkpkkkrrkkppbrkk',
    'kroyrrkppkrorkkppkk',
    'krbroyykpkboyrkkppk',
    'kmpkbbrrkkmbookbkpkk',
    'kpkppdkbbkkdmkkrrkpk',
    'kkpdmkkdmppkppkbrkpk',
    '.kkrrokppkkbmkpkbkdk',
    '.kmbroykkpbrokkpkpk',
    '.kdpkrrbkkpborkkpk',
    '..kkppbmkppmbkppk',
    '....kkppkkpppkkk',
    '......kkkkkkk',
])

const guard = sprite([
    '.......kkkkk',
    '......kccclk',
    '.....kcllkk',
    '.....kllk',
    '...kkkiikkk',
    '..kcchiiiick',
    '.kicciiicccck',
    '.kciicccclllk',
    '.kcllluuuuiik',
    '.kiikkkkkkcck..k',
    '.kclkiikkickk.kik',
    '.kllkkkkkkluk.kik',
    '..kclllluukk..kik',
    '..kkcccikkllkkkck',
    '.kuiiiiicklcckkyk',
    '.kiclclllkykkkyyyk',
    '.klclclllkllckkok',
    '..klccclklllukk',
    '...klllkukkllk',
    '....kkk...kkk',
])
const bow = sprite([
    '............kk',
    '..........kkyk',
    '.........kyyk',
    '........kyok',
    '.....kkkork',
    '....kwwyykk',
    '...kwyyyyyok',
    '..kyyyooyyook',
    '.kyyookkoyork..kk',
    '.kyokkkkkoork..kyk',
    'kyokkwkkwkkbk.k.kok',
    'korkkkkkkkkpk.k..kyk',
    'krrkkppppkrok.k..kyk',
    '.kkkkoyyyorkkkk..kyk',
    '...kykroorkoykwwwwwhk',
    '..kyykppobkbkkk..kyk',
    '..kkkooyyork..k.kok',
    '...kbrrkkbrk..kkyk',
    '...kppk.kppk...kk',
    '....kk...kk',
])
const medic = sprite([
    '.....kkkk......kkk',
    '....kiiiik....kwhwk',
    '...kihhhwik..kwfyfwk',
    '..kwhheehwik..kwwyk',
    '..kihfeefhik...kyk',
    '.kihheeeehhik..kok',
    '.kihhheehhik...kok',
    '.kfiiiiiiifk...kok',
    '.keekkkkkgek...kok',
    '.kfgkfkkfkgk...kok',
    '.kfgkkkkkkgk...kok',
    '..kigkkkkfik..kkok',
    '..khiifyfikfkkifok',
    '.kffkifyfikegfkkok',
    '.kigkfhihifgkk.kok',
    '..kgefiiifegk..kok',
    '.kgeffihiffeek.kok',
    '.kfiiifffiiffk.kk',
    '..kkkkggkkkkk',
    '......kk',
])

export const party: Record<Role, HTMLCanvasElement> = { guard, bow, medic }
export const roleInk: Record<Role, string> = { guard: '#8fceff', bow: '#ffcf63', medic: '#65ffca' }

export const skull = sprite([
    '...kkkkkk',
    '..kiiihhhk',
    '..khhhhihk',
    '..khkkkkik',
    '..kikkkkik',
    '..kiihhiik',
    '...kikkik',
    '...kkkkkk',
])
export const crown = sprite(
    ['k.....k', 'kyk..kw', 'kyykkyw', 'koyywyw', 'kryyoyy', '..kkkkk', '..kyyoy', '..kkkkk'],
    true,
)
// Edge, primary, highlight, white point and shadow.
export const tones: Record<Move, [string, string, string, string, string]> = {
    Slam: ['#ff8041', '#ff4c23', '#ffc149', '#fff5a0', '#732332'],
    Ring: ['#46dbff', '#2072fb', '#6beaff', '#f1ffff', '#233789'],
    Cross: ['#c588ff', '#9240fe', '#ed98ff', '#fff6ff', '#532380'],
    Cleave: ['#5ff7ab', '#0dba8a', '#88ffbc', '#eeffbd', '#155463'],
}

export const pause = sprite([
    '..........',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..ww..ww..',
    '..........',
])
export const sound = sprite([
    '..........',
    '.....w..w.',
    '....ww...w',
    '...www.w.w',
    '.wwwww.w.w',
    '.wwwww.w.w',
    '.wwwww.w.w',
    '...www.w.w',
    '....ww...w',
    '.....w..w.',
])
export const muted = sprite([
    '..........',
    '.....w....',
    '....ww....',
    '...www.r.r',
    '.wwwww..r.',
    '.wwwww.r.r',
    '.wwwww....',
    '...www....',
    '....ww....',
    '.....w....',
])
