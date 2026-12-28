"""Run from repo root with numpy, scikit-learn 1.8, protobuf and onnx 1.17.
Synthetic samples only. Export shared patch regressors as fully convolutional nets.
"""
from pathlib import Path
import numpy as np
from sklearn.neural_network import MLPRegressor
from onnx import helper as h, TensorProto, numpy_helper, checker, save

rng = np.random.default_rng(92)
def fit(name, x, target, width):
    inputs=x.reshape(len(x),-1).astype('float32')
    reg=MLPRegressor(hidden_layer_sizes=(width,8),random_state=92,max_iter=60,early_stopping=True,
                     learning_rate_init=.003,batch_size=256)
    reg.fit(inputs[:-2000],target[:-2000].astype('float32'))
    pred=reg.predict(inputs[-2000:])
    print(name, 'test MAE',np.mean(abs(pred-target[-2000:])))
    nodes=[]; params=[]; last='input'
    for i,(weight,bias) in enumerate(zip(reg.coefs_,reg.intercepts_)):
        kernel=x.shape[1] if i==0 else 1
        filt=weight.T.reshape(len(bias),-1,kernel,kernel)
        w,b='w'+str(i),'b'+str(i)
        params.extend([numpy_helper.from_array(filt,w),numpy_helper.from_array(bias,b)])
        out='conv'+str(i)
        nodes.append(h.make_node('Conv',[last,w,b],[out],kernel_shape=[kernel,kernel]))
        last=out
        if i<2:
            last='relu'+str(i)
            nodes.append(h.make_node('Relu',[out],[last]))
    def info(n):
        return h.make_tensor_value_info(n,TensorProto.FLOAT,[1,1,None,None])
    graph=h.make_graph(nodes,name,[info('input')],[info(last)],params)
    model=h.make_model(graph,opset_imports=[h.make_opsetid('',13)],ir_version=8)
    checker.check_model(model)
    save(model,Path('public/models')/(name+'.onnx'))

n=42000
def param(lo,hi):
    return rng.uniform(lo,hi,(n,1,1))
# Infer illumination at the centre of a patch despite type and line art.
y,x=np.mgrid[-3:4,-3:4]
paper=np.clip(param(.46,1.1)+x*param(-.035,.035)+y*param(-.035,.035),.4,1)
occlusion=(rng.random(paper.shape)<param(.04,.6))*rng.uniform(.05,.75,paper.shape)
patch=paper*(1-occlusion)+rng.normal(0,.009,paper.shape)
fit('paper-v1',patch,paper[:,3,3],24)
# Infer a residual from blurred, noisy horizontal, vertical and oblique strokes.
y,x=np.mgrid[-2:3,-2:3]
a=param(0,np.pi)
ink=np.clip(param(.6,3)-abs(x*np.cos(a)+y*np.sin(a)+param(-4,4)),0,1)
clean=param(.65,1)-ink*param(.1,.65)
blur=clean.copy()
for _ in range(2):
    avg=sum(np.roll(blur,s,k) for s in [-1,1] for k in [1,2])/4
    blur+=param(0,.65)*(avg-blur)
blur+=rng.normal(size=blur.shape)*param(.001,.035)
fit('stroke-v1',blur[:,1:4,1:4],(clean-blur)[:,2,2],12)
