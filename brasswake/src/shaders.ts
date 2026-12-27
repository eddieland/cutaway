import { materialIds } from './materials.ts'
import { traitsRow } from './motion.ts'

export const vertexSource = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 color;
layout(location=2) in vec3 code;
layout(location=3) in vec4 place;
layout(location=4) in vec4 clothes;
layout(location=5) in vec4 pose;
uniform vec3 eye, rightDir, upDir, forwardDir;
uniform vec2 focal;
uniform float time;
uniform mat4 lightSpace;
out vec3 world;
flat out float tag, surface,wear,fade;
out vec3 local;
uniform int mode;
uniform highp sampler2D joints;
out vec3 pigment;

vec3 unpackDye(float value){
    uint c=uint(value);
    return vec3(c>>16,(c>>8)&255u,c&255u)/255.;
}
void main(){
    fade=mode==1?floor(pose.w/1048576.):0.;
    float hat=mod(pose.w,4.);
    float tool=mod(floor(pose.w/4.),8.);
    float seed=mod(floor(pose.w/32.),8192.);
    float mood=mod(floor(pose.w/262144.),4.);
    wear=fract(seed*.75487766);
    vec3 p=pos, c=color/255.;
    local=pos;
    surface=mod(code.z,32.);
    tag=mode==1?(code.x>=23.&&code.x<31.?20.:0.):code.x;
    float part=code.x;
    float dye=code.y;
    if(part==10. && mode==0){
        gl_Position=vec4(pos.xy,.99999,1.);
        world=pos;
        return;
    }
#ifdef FIGURES
    {
        if(dye==7. && seed!=17. && seed!=0.)c=vec3(.28,.20,.153);
        if(dye==8. && wear>.4){
            c*=local.y<.3?vec3(.39,.51,.55):vec3(.76,.88,.96);
        }
        if(dye==1.) c*=unpackDye(clothes.x);
        if(dye==2.) c*=unpackDye(clothes.y);
        if(dye==3.) c*=unpackDye(clothes.z);
        if(dye==4.) c*=unpackDye(clothes.w);
        bool rigged=pose.x < -1.;
        if(part>=23. || part==6.){
            vec4 traits=rigged?texelFetch(joints,ivec2(${traitsRow * 3},int(-pose.x-2.)),0):vec4(.4,.3,0.,0.);
            if(part>=31.){
                // Fold the two phalanges at the knuckles, leaving the index free to point.
                float s=sign(p.x);
                bool point=(traits.w==1. || traits.w==5.) && s>0.;
                bool hold=point || traits.w==2. || (traits.w==3. && s>0.) || (traits.w>=4. && s<0.);
                if(part==35.){
                    if(!hold){
                        float t=max(0.,.278-abs(p.x));
                        p.x+=s*t*.41;
                        p.y-=t*1.17;
                    }
                }else{
                    bool grip=hold && !(point && part>=33.);
                    vec2 xy=vec2(abs(p.x)-.304,p.y-.766);
                    if(mod(part,2.)==0.){
                        xy.y+=.065;
                        xy=grip?mat2(.12,-.993,.993,.12)*xy:mat2(.997,-.074,.074,.997)*xy;
                        xy.y-=.065;
                    }
                    xy=grip?mat2(.30,-.954,.954,.30)*xy:mat2(.999,-.045,.045,.999)*xy;
                    if(!hold){
                        xy.y*=.71;
                        xy.x+=.22*xy.y;
                    }
                    p.xy=vec2(s*(.304+xy.x),.766+xy.y);
                }
            }else{
                float age=traits.x;
                bool elder=age>.73;
                bool beard=age>.24 && (elder || (wear>.55 && seed!=3.));
                float shape=mod(seed,4.);
                float side=abs(p.x);
                if(part==6.){
                    if(!beard)p=vec3(0.,1.69,0.);
                    else p.y=1.69+(p.y-1.69)*(elder?1.06:.51);
                }
                if(part==28.){
                    if(shape==3. || (shape==2. && wear>.43))p.y-=max(0.,1.76-p.y)*.53;
                    else if(shape==1.)p.x+=.027*max(0.,p.y-1.81)*6.;
                }
                if( (part==6.||part==28.) && elder)
                    c=mix(c,vec3(.87,.84,.77),.56+.30*step(.075,side));
                if(part==23. && elder)c=mix(c,vec3(.63,.54,.43),.68);
                float smile=mood==1.?1.:mood==2.?-.83:-.42;
                if(part==23.){
                    p.y+=(side-.05)*(mood==2.?.33:mood==1.?-.12:-.36);
                    p.y+=mood==2.?-.011:.009;
                }
                if(part==24.||part==25.){
                    float clock=fract(time*(.25+.078*wear)+seed*.688);
                    float lid=smoothstep(.007,.028,abs(clock-.5));
                    p.y=1.74+(p.y-1.74)*(.1+.9*lid)*(mood==2.?.7:mood==1.?.81:1.)*(1.08-age*.26);
                    if(part==24. && lid<.38)c=vec3(.23,.111,.07);
                    if(part==25.){
                        float gaze=sign(p.x)*.006+(mood==1.?.004:mood==2.?-.002:.001);
                        p.x+=gaze;
                        p.z-=gaze*sign(p.x)*.36;
                    }
                }
                if(part==26.){
                    p.y+=smile*(side*.44-.004);
                    if(mood==0.)p.y-=.013*step(p.y,1.651);
                    p.z+=.004;
                }
                if(part==27. && !elder)p=vec3(0.,1.7,0.);
                if(part==29. || part==6.){
                    p.x*=1.+(traits.y-.34)*clamp((1.76-p.y)*2.9,0.,.44);
                    if(part==29.){
                        if(p.z>.19){
                            p.z+=.055*traits.z+age*.039-.018;
                            p.y+=traits.z*.031-age*.009;
                        }
                        c*=vec3(1.,1.-age*.078,1.-age*.1);
                    }
                }
                p.x*=.979+.014*shape;
            }
        }
        if(dye>=9. && tool!=dye-8.) p=vec3(.28,.78,.091);
        vec3 bind=p;
        if(rigged){
            ivec2 q=ivec2(int(code.z)/32*3,int(-pose.x-2.));
            vec4 v=vec4(p,1.);
            p=vec3(dot(texelFetch(joints,q,0),v),
                   dot(texelFetch(joints,q+ivec2(1,0),0),v),
                   dot(texelFetch(joints,q+ivec2(2,0),0),v));
            // Let loose cloth settle on the floor independently of the falling shoulders.
            if((part==5. || part==21.) && p.y<0.)p.y=max(p.y,texelFetch(joints,ivec2(${traitsRow * 3 + 1},q.y),0).x);
        }
        if(!rigged || pose.y>=8.){
            vec3 gait=pose.xyz;
            if(pose.y>=8.){
                // Quantized stature and breadth accompany the three packed angles.
                gait=unpackDye(pose.z)*8.-4.;
            }
            if(part>0. && part<=4.){
                bool leg=part<3.;
                float a=part==1.?gait.x:part==2.?-gait.x:part==3.?gait.y:gait.z;
                float y=leg?.848:1.427;
                bind.y-=y;
                bind.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*bind.yz;
                if(leg)bind.y/=max(.8,cos(a));
                bind.y+=y;
            }
            if(part==5.)bind.x+=.22*sin(time*2.+place.x)*(1.54-bind.y);
            bind.y+=.025*abs(gait.x);
            if(pose.y>=8.){
                float codeBody=floor((pose.y-8.)*.5);
                float height=1.65+floor(codeBody/128.)/160.;
                float width=mod(codeBody,128.)*.01;
                bind.y+=min(1.,bind.y/1.59)*(height-1.88);
                bind.x*=pos.y>1.56?.875:width;
            }
            p=rigged?mix(p,bind,mod(pose.y-8.,2.)):bind;
        }
        {
            float a=place.w;
            p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;

        }
        p+=place.xyz;
    }
#else
    {
        if(mode==2){
            float a=place.w;
            {
                if(part==12.){
                    float shape=sin(place.x*2.74+place.z*.71);
                    p.xz*=1.+shape*.21;
                    p.x+=shape*p.y*.063;
                }
                p*=clothes.x;
                p.xy=mat2(cos(clothes.y),-sin(clothes.y),sin(clothes.y),cos(clothes.y))*p.xy;
                p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
            }
            p+=place.xyz;
            c*=clothes.z;
        }
        if(part>=17. && part<=19.){
            float age=clothes.w;
            float a=dye*2.4+place.w;
            p+=vec3(cos(a),.69+.14*dye,sin(a))*age*(1.+fract(dye*.76));
            p.y-=age*age*9.;
        }
        if(part==15.||part==16.){
            float smoke=part==15.?1.:0.;
            float age=fract(time*(1.26-smoke*.79)+dye);
            p.y+=.56+age*(1.41+smoke*1.54);
            p.x+=age*(.47+.26*sin(7.*age+dye*24.));
            p.z+=age*.19*cos(13.*age+dye*21.);
            c*=1.-age*.38;
        }
        if(part==14.)p.x+=sin(time*9.+dye*11.)*pos.y*.14;
        if(part==12.){
            p.x+=.053*sin(time*1.54+.83*p.z+p.y*.74);
            p.z+=.04*cos(time*1.24+.61*p.x);
        }
        if(part==2.) p.x+=.14*sin(3.*time+p.x*2.+p.y)*dye;
        if(part==3.) p.x+=mod(time*.38,230.);

        if(part==8. || part==9.) p.z+=(part==8.?1.:-1.)*.86*sin(time*1.4);

    }
#endif
    world=p;
#ifdef DEPTH
    gl_Position=lightSpace*vec4(p,1.);
#else
    vec3 v=p-eye;
    float z=dot(v,forwardDir);
    gl_Position=vec4(dot(v,rightDir)*focal.x,dot(v,upDir)*focal.y,z*1.0005-.16,z);
    float tint=mode==1?(hat>2.5||part==5.?1.:.84):.77;
    pigment=mix(vec3(dot(c,vec3(.32,.56,.12))),c,tint);
#endif
}`

const dissolve = `
void coverage(){
#ifdef FIGURES
    if(fade>0.){
        // Ordered eight-sample dissolve. Matching thresholds keep the ground
        // covered wherever the two opaque silhouettes coincide.
        ivec2 cell=ivec2(gl_FragCoord.xy);
        int x=cell.x&3;
        float rank=float(((x^(cell.y&1))&1)*4+(cell.y&1)*2+x/2);
        if((rank<mod(fade,8.))==(fade<8.))discard;
    }
#endif
}`
export const shadowSource = `#version 300 es
precision highp float;
flat in float fade;
${dissolve}
void main(){coverage();}`

export const fragmentSource = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world, pigment;
flat in float tag,surface,wear,fade;
in vec3 local;
uniform highp sampler2DArray patterns;
uniform sampler2D contact;
uniform vec2 origin;
${materialIds}
uniform sampler2DShadow depthMap;
uniform mat4 lightSpace;
uniform vec3 sun,eye,haze;
uniform float day,time;
uniform vec3 rightDir,upDir,forwardDir;
uniform vec2 focal;
uniform float rain;
uniform vec4 lamps[18];
uniform int lampCount;
#ifdef LOW
const int tier=0;
#else
uniform int tier;
#endif
uniform vec2 texel;
out vec4 pixel;
${dissolve}

float visibility(vec3 normal){
    vec3 q=(lightSpace*vec4(world+normal*(texel.y*.65),1.)).xyz*.5+.5;
    float edge=max(abs(q.x-.5),abs(q.y-.5));
    if(edge>=.5) return 1.;
    if(tier<2)return mix(texture(depthMap,q),1.,smoothstep(.42,.5,edge));
    vec2 o=vec2(.75,.25)*texel.x;
    float s=texture(depthMap,q+vec3(o,0.))+texture(depthMap,q-vec3(o,0.));
    o=vec2(-o.y,o.x);
    s+=texture(depthMap,q+vec3(o,0.))+texture(depthMap,q-vec3(o,0.));
    return mix(s*.25,1.,smoothstep(.42,.5,edge));
}

vec3 paintGround(out float seal) {
    vec2 p=world.xz;
    vec2 turf=texture(patterns,vec3(p*.35,GRASS)).rg;
    vec2 a=abs(p);
    float r=max(a.x,a.y);
    float t=min(a.x,a.y)-1.98;
    if(p.x<36. && p.x>-36.)t=min(t,abs(p.y-39.)-2.13);
    float road=min(t,(a.x+a.y-11.)*.71)+(turf.y-.5)*1.43;
    float width=max(.055,fwidth(road)*.43);
    float onRoad=1.-smoothstep(-width,width,road);
    float paved=1.-smoothstep(14.6,16.1,r+turf.y);
    vec2 joints=texture(patterns,vec3(p*.242,COBBLE)).rg;
    float grit=texture(patterns,vec3(p*.42,PATH)).r;
    vec3 grass=vec3(.334,.353,.149)*(1.06*turf.r+.44);
    vec3 soil=vec3(.58,.451,.278)*(1.36*grit+.32);
    vec3 stones=vec3(.628,.531,.422)*(.1+1.76*joints.r);
    vec3 base=surface==GRASS?grass:mix(pigment,vec3(.61,.65,.68),surface==SNOW?.34:0.);
    if(surface!=GRASS)base*=.44+texture(patterns,vec3(p*.23,surface)).r*1.16;
    // The drift spans both terrain meshes so the edge is independent of tile boundaries.
    if(surface==SNOW || (p.y<-17. && a.x<23.)){
        float drifts=texture(patterns,vec3(p*.097,GRASS)).g;
        float snow=smoothstep(-.39,.31,-p.y-22.7+4.9*(drifts-.5)+3.8*(turf.y-.5)+2.*(grit-.5));
        vec3 ice=vec3(.62,.69,.72)*(.52+grit);
        if(p.y>-27.)base=mix(grass,ice,snow);
        vec2 trail=vec2(p.x+.19*sin(p.y*1.3),p.y+.071*cos(1.9*p.y));
        float side=sign(fract(trail.y*.655)-.5);
        float f=fract(trail.y*1.31)-.39;
        float dx=trail.x*side-.21+.073*f;
        float sole=min(length(vec2(dx*8.,(f+.093)*5.6)),length(vec2(dx*10.,(f-.184)*10.)));
        float printShade=smoothstep(.76,1.16,sole+.26*(grit-.5));
        vec3 packed=vec3(.51,.53,.53)*(.46+grit);
        packed*=1.-.42*(1.-printShade)*(1.-smoothstep(18.,34.,length(world-eye)));
        soil=mix(soil,packed,snow);
    }
    if(surface==SAND)soil=mix(soil,base,.62);
    seal=onRoad*paved*joints.y;
    vec3 c=mix(base,mix(soil,stones,paved),onRoad);
    vec2 uv=(p-origin)/32.;
    float fade=smoothstep(.43,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    return c*(1.-(1.-fade)*texture(contact,uv).r*.83);
}
vec3 finish(vec3 c){
    if(surface==PLAIN) return c;
    vec3 axis=abs(cross(dFdx(local),dFdy(local)));
    vec2 uv=axis.y>max(axis.x,axis.z)?local.xz:vec2(axis.x>axis.z?local.z:local.x,local.y);
    if(surface==TILE)uv=abs(axis.z)>abs(axis.x)?local.xz:local.zx;

    float freq=surface==CLOTH||surface==METAL||surface==MAIL?.92:surface==TILE?.356:.43;
    vec2 tex=texture(patterns,vec3(uv*freq,surface)).rg;
    c*=tex.r*1.98;
    if(surface==MAIL||surface==METAL){
        c=mix(c,vec3(.34,.235,.149),wear*wear*(.18+.41*smoothstep(.48,.81,tex.y)));
    }
    if(surface==STONE){
        float moss=1.-smoothstep(.31,1.38,world.y+(.5-tex.y)*1.45);
        c*=.87+.23*tex.y;
        c=mix(c,c*vec3(.53,.66,.28),moss);
    }
    if(surface==PLASTER){
        float stain=1.-smoothstep(.06,.88,local.y+tex.r*.37);
        c*=mix(vec3(1.),vec3(.49,.46,.38),stain);
        float stud=abs(fract((world.x+1.)/.76)-.5);
        float edge=min(abs(world.y-3.35),abs(world.y-4.));
        c*=.75+.25*smoothstep(0.,.41,edge)-.12*smoothstep(.31,.49,stud);
    }
    return c;
}

vec3 heavens(vec3 ray){
    float dusk=1.-abs(day*2.-1.);
    vec3 zenith=mix(vec3(.047,.076,.18),vec3(.23,.47,.69),day);
    zenith=mix(zenith,vec3(.31,.32,.54),dusk);
    vec3 sky=mix(haze,zenith,smoothstep(-.08,.68,ray.y));
    float dist=length(ray-sun);
    sky+=vec3(.47,.26,.085)*exp(-dist*5.)*(1.-rain);
    sky=mix(sky,vec3(1.,.93,.68),(1.-smoothstep(.043,.047,dist))*(1.-rain));
    vec2 uv=vec2(ray.x+ray.z*.36,ray.y)*vec2(.79,1.18)+vec2(time*.004,.24);
    vec2 cloud=texture(patterns,vec3(uv,CLOUD)).rg;
    vec3 edge=mix(vec3(.21,.24,.36),vec3(1.,.975,.91),day)+dusk*vec3(.44,.12,.01);
    sky=mix(sky,mix(haze,edge,cloud.x),cloud.y*smoothstep(.01,.13,ray.y));
    return mix(sky,vec3(.21,.26,.35)*(.61+day*.79),rain*.55);
}
vec3 pools(vec3 n,vec3 c,vec3 reflected,float gloss){
    vec3 glow=vec3(0.);
    for(int i=0;i<lampCount;i++){
        vec3 v=lamps[i].xyz-world;
        float d=dot(v,v);
        if(tier==2 && gloss>.0 && n.y>.85 && reflected.y>.02 && v.y>0.){
            // Intersect the reflected ray with the source height. Stretch the highlight
            // along the line of sight and let dry mortar interrupt it.
            vec2 delta=reflected.xz*(v.y/reflected.y)-v.xz;
            float across=dot(delta,normalize(vec2(-reflected.z,reflected.x)));
            float stripe=1./(1.+across*across*28.+dot(delta,delta)*.43);
            glow+=vec3(.96,.51,.17)*lamps[i].w*gloss*stripe/(1.+d*.022);
        }
        if(d>54.)continue;
        vec3 l=v*inversesqrt(max(.002,d));
        float power=lamps[i].w*max(0.,1.-d/54.)/(1.+.41*d);
        float sparkle=pow(max(0.,dot(l,reflected)),26.)*gloss;
        glow+=vec3(1.,.477,.127)*power*(c*(.48+1.99*max(0.,dot(n,l)))+sparkle*3.5);
    }
    return glow;
}

vec3 lake(vec3 ray){
    vec2 p=world.xz;
    float drift=texture(patterns,vec3(p*.085+vec2(0.,time*.013),GRASS)).g;
    p+=vec2(drift,.65*drift);
    float ripple=sin(p.y*1.76+p.x*2.+time)*.89+sin(p.x*.79-time*.34);
    float wave=sin(p.x*3.+p.y*7.+time*1.7+ripple)+sin(p.y*11.-p.x*2.2-time*1.37-ripple);
    float chop=texture(patterns,vec3(p*.19+vec2(.018*time,0.),GRASS)).g-.5;
    vec3 n=normalize(vec3(wave*.033,1.,.13*chop+.027*sin(p.y*7.+time)));
    vec3 reflected=reflect(ray,n);
    vec3 base=mix(vec3(.025,.123,.21),vec3(.075,.365,.437),day);
    float rim=pow(1.-abs(dot(ray,n)),3.);
    vec3 reflection=heavens(reflected);
    vec3 water=mix(base,reflection,.24+.51*rim+wave*.023);
    water+=vec3(1.,.79,.46)*smoothstep(.982,1.,dot(sun,reflected))*(.46+chop);
    water+=vec3(.15,.21,.24)*smoothstep(1.77,2.35,wave+chop)*drift;
    return water+pools(n,base,reflected,.95);
}

void main(){
    coverage();
#ifndef FIGURES
    if(tag==10.){
        vec2 offset=world.xy/focal;
        pixel=vec4(heavens(normalize(forwardDir+rightDir*offset.x+upDir*offset.y)),1.);
        return;
    }
#endif
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    float light=visibility(n)*max(0.,dot(sun,n));
    vec3 sky=mix(vec3(.44,.36,.29),vec3(.48,.56,.69),n.y*.5+.5);
    float seal=0.;
#ifdef FIGURES
    vec3 c=tier==0?pigment:finish(pigment);
#else
    vec3 c=tier==0?pigment:tag==11.?paintGround(seal):finish(pigment);
    if(tag==13. && world.z<0.){
        float band=world.y*.67+world.x*.19+world.z*.08;
        float strata=fract(band+.12*sin(world.x*.72)+.06*sin(world.z*2.));
        c*=.93+.14*step(.22,strata)*smoothstep(.34,.67,c.r);
        float snow=smoothstep(.49,.64,n.y)*smoothstep(12.,20.,world.y);
        c=mix(c,vec3(.79,.81,.83),snow);
    }
#endif
    float dusk=1.-abs(2.*day-1.);
    vec3 ray=normalize(world-eye);
    vec3 reflected=reflect(ray,n);
    float metal=surface==METAL||surface==MAIL?1.:0.;
    float wet=rain*seal;
    float gloss=metal*.61+wet;
    vec3 direct=mix(vec3(.25,.34,.61),vec3(.83,.707,.52),day);
    direct+=dusk*vec3(.53,.09,-.12);
    vec3 fill=mix(vec3(.51,.68,1.07),vec3(1.),day);
    vec3 lit=c*(sky*fill+light*direct*(1.-rain*.57));
    // A little ground bounce reaches the sockets even below a broad brim.
    if(tag==20.)lit+=c*vec3(.31,.246,.18)*(.67+.33*day);
    lit+=metal*vec3(.93,.87,.74)*light*pow(max(0.,dot(reflected,sun)),16.);
    lit+=metal*vec3(.12,.15,.2)*max(0.,reflected.y);
#ifdef FIGURES
    if(surface==CLOTH || surface==LINEN){
        // Broad, dark folds at compression points in garment space. No additive flecks.
#ifndef LOW
        float t=local.y;
        float seam=1.-smoothstep(.0,.19,abs(t-1.03));
        float sleeve=smoothstep(.155,.245,abs(local.x))*smoothstep(.96,1.07,t);
        float pull=sin(49.*t+local.x*13.+abs(local.z)*23.);
        float fold=pow(max(0.,pull),3.)*max(seam,sleeve);
        lit*=1.-.19*fold;
#endif
        if(surface==LINEN)lit+=c*.07;
    }
    if(surface==LEATHER){
        lit*=vec3(1.04,.89,.76);
        float glint=max(0.,dot(reflected,sun));
        glint*=glint;
        glint*=glint;
        lit+=vec3(.29,.17,.086)*glint*glint*light;
        lit+=vec3(.085,.046,.022)*pow(1.-abs(dot(ray,n)),3.);
    }
    if(surface==BRASS){
        float band=smoothstep(.16,.56,reflected.y);
        vec3 skyBand=vec3(1.,.84,.48)*band;
        lit=lit*(.71+.26*n.y)+(.34+.37*day)*skyBand;
        lit+=vec3(.05,.102,.086)*wear*max(0.,-n.y);
    }
#else
    if(wet>0.){
        float fresnel=pow(1.-abs(dot(ray,n)),2.);
        float streak=texture(patterns,vec3(world.xz*vec2(.33,1.12),GRASS)).y;
        reflected.xz+=.076*(streak-.5);
        lit=mix(lit,haze,wet*(.11+.63*fresnel));
        lit+=vec3(.13,.18,.23)*wet*streak*streak;
        lit+=wet*vec3(.09,.14,.2)*(.33+fresnel);
    }
#endif
    lit+=pools(n,c,reflected,gloss);
    lit+=vec3(.037,.049,.084)*(1.-day);
    lit+=vec3(.08,.067,.061)*dusk;
#ifndef FIGURES
    if(tag==4.)lit=lake(ray);
    if(tag==11. && world.y<-.31){
        float edge=1.-smoothstep(.012,.094,abs(world.y+.558+.057*sin(world.x*4.+world.z*7.+time)));
        float foam=edge*texture(patterns,vec3(world.xz*.34,GRASS)).g;
        lit=mix(lit,lake(ray)+vec3(.15,.18,.18)*foam,1.-smoothstep(-.55,-.31,world.y));
    }
#endif
    lit=lit/(1.+max(lit-vec3(.76),0.)*.64);
#ifndef FIGURES
    if(tag==1.){
        float wick=.94+.05*sin(time*5.+world.x);
        lit=mix(vec3(1.,.72,.21)*wick+.21*pigment,pigment,day);
    }
    if(tag==14.)lit=pigment*vec3(1.56,1.2,.58)+vec3(.31,.1,.03);
    if(tag==15.)lit=pigment*.66+haze*.34;
    if(tag==19.)lit=vec3(1.,.87,.41);
    if(tag==16.)lit=vec3(1.,.71,.23);
    if(tag==3.)lit=mix(haze,vec3(.97,.94,.85),day);
#endif
    float distanceM=length(world-eye);
    float fog=smoothstep(14.,114.,distanceM)*.71;
    fog+=.18*exp(-max(0.,world.y)*.13)*smoothstep(20.,88.,distanceM);
    if(tag==13.)fog=.1+smoothstep(18.,113.,distanceM)*.51;
    fog+=rain*.31*smoothstep(7.,61.,distanceM);
    pixel=vec4(mix(lit,haze,min(1.,fog)),tag==15.?.32:1.);
}`
