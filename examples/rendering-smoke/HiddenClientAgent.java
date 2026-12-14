import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.security.ProtectionDomain;

import jdk.internal.org.objectweb.asm.ClassReader;
import jdk.internal.org.objectweb.asm.ClassVisitor;
import jdk.internal.org.objectweb.asm.ClassWriter;
import jdk.internal.org.objectweb.asm.MethodVisitor;
import jdk.internal.org.objectweb.asm.Opcodes;

public final class HiddenClientAgent {
    private static final String GLFW = "org/lwjgl/glfw/GLFW";
    private static final int GLFW_VISIBLE = 0x00020004;

    private HiddenClientAgent() { }

    public static void premain(String arguments, Instrumentation instrumentation) {
        instrumentation.addTransformer(new ClassFileTransformer() {
            @Override
            public byte[] transform(ClassLoader loader, String name, Class<?> type,
                                    ProtectionDomain domain, byte[] bytes) {
                return GLFW.equals(name) ? hideGlfwWindow(bytes) : null;
            }
        });
    }

    private static byte[] hideGlfwWindow(byte[] bytes) {
        var reader = new ClassReader(bytes);
        var writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        reader.accept(new ClassVisitor(Opcodes.ASM8, writer) {
            @Override
            public MethodVisitor visitMethod(int access, String name, String descriptor,
                                             String signature, String[] exceptions) {
                MethodVisitor method = super.visitMethod(access, name, descriptor, signature, exceptions);
                if ("glfwShowWindow".equals(name) && "(J)V".equals(descriptor)) {
                    method.visitCode();
                    method.visitInsn(Opcodes.RETURN);
                    method.visitMaxs(0, 0);
                    method.visitEnd();
                    return null;
                }
                if (!"nglfwCreateWindow".equals(name) || !"(IIJJJ)J".equals(descriptor)) return method;
                return new MethodVisitor(Opcodes.ASM8, method) {
                    @Override
                    public void visitCode() {
                        super.visitCode();
                        // 只约束本次测试进程的窗口可见性，保留真实渲染上下文。
                        visitLdcInsn(GLFW_VISIBLE);
                        visitInsn(Opcodes.ICONST_0);
                        visitMethodInsn(Opcodes.INVOKESTATIC, GLFW, "glfwWindowHint", "(II)V", false);
                    }
                };
            }
        }, 0);
        return writer.toByteArray();
    }
}
