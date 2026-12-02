// usage: cutout <input.png> <x> <y> <w> <h> <output.png>
// Crops a region (top-left origin) and removes the background with Vision's
// on-device foreground segmentation. Writes an RGBA PNG.
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let full = CGImageSourceCreateImageAtIndex(src, 0, nil)!
let rect = CGRect(x: Int(a[2])!, y: Int(a[3])!, width: Int(a[4])!, height: Int(a[5])!)
let crop = full.cropping(to: rect)!

let handler = VNImageRequestHandler(cgImage: crop)
let request = VNGenerateForegroundInstanceMaskRequest()
try handler.perform([request])
guard let obs = request.results?.first else { print("no foreground found"); exit(1) }
print("instances:", obs.allInstances.count)
let buffer = try obs.generateMaskedImage(ofInstances: obs.allInstances, from: handler, croppedToInstancesExtent: false)
let ci = CIImage(cvPixelBuffer: buffer)
let ctx = CIContext()
let out = ctx.createCGImage(ci, from: ci.extent)!
let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[6]) as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dest, out, nil)
CGImageDestinationFinalize(dest)
print("wrote", a[6], out.width, "x", out.height)
