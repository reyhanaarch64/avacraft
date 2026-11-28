# AVACRAFT Architecture

## Threads
- `android_main` / native app glue owns the game loop, OpenGL ES context, world state, and input queue.
- Android UI/Main thread owns lifecycle and the thin Java audio bridge.
- JNI communication is limited to audio commands. Native audio commands use `JavaBridge` command queueing and attach `JNIEnv` only when posting.

## Modules
- `core`: math and shared primitive types.
- `platform`: input and JNI bridge.
- `render`: EGL-independent mesh/renderer code and OpenGL ES shaders.
- `world`: block registry, 16 x 256 x 16 chunks, streaming and raycasts.
- `entity`: player state, collision and hotbar inventory.
- `game`: game loop integration and block interactions.

## Native boundary
The Java side initializes `GameActivity`; movement and camera input arrives from native app glue. Native-to-Java audio commands are queued in `platform::JavaBridge` and posted with `AttachCurrentThread`.
